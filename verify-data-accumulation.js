#!/usr/bin/env node

/**
 * 验证数据累积脚本
 * 用于检查数据文件是否在累积而非清除更替
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data', 'addresses');

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

function formatDate(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 19).replace('T', ' ');
}

function analyzeAddressFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(content);
    const stats = fs.statSync(filePath);
    
    return {
      address: data.address,
      timestamp: data.timestamp,
      lastModified: stats.mtime.getTime(),
      fillsCount: data.fills?.length || 0,
      fileSize: stats.size,
      dataRange: data.dataRange ? {
        days: data.dataRange.days.toFixed(2),
        oldest: formatDate(data.dataRange.oldestTime),
        newest: formatDate(data.dataRange.newestTime),
      } : null,
    };
  } catch (error) {
    console.error(`Error reading ${filePath}:`, error.message);
    return null;
  }
}

function main() {
  console.log('🔍 数据累积验证工具\n');
  console.log('='.repeat(80));
  
  if (!fs.existsSync(DATA_DIR)) {
    console.log(`❌ 数据目录不存在: ${DATA_DIR}`);
    return;
  }
  
  const files = fs.readdirSync(DATA_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => path.join(DATA_DIR, f));
  
  if (files.length === 0) {
    console.log('📭 没有找到数据文件');
    return;
  }
  
  console.log(`\n📊 找到 ${files.length} 个地址数据文件\n`);
  
  const results = files
    .map(analyzeAddressFile)
    .filter(r => r !== null)
    .sort((a, b) => b.fillsCount - a.fillsCount);
  
  // 显示每个文件的信息
  results.forEach((result, index) => {
    console.log(`\n${'─'.repeat(80)}`);
    console.log(`📁 文件 ${index + 1}: ${result.address}`);
    console.log(`   📈 Fills 数量: ${result.fillsCount.toLocaleString()}`);
    console.log(`   💾 文件大小: ${formatBytes(result.fileSize)}`);
    console.log(`   🕐 最后修改: ${formatDate(result.lastModified)}`);
    console.log(`   🕐 数据时间戳: ${formatDate(result.timestamp)}`);
    
    if (result.dataRange) {
      console.log(`   📅 数据范围:`);
      console.log(`      - 天数: ${result.dataRange.days} 天`);
      console.log(`      - 最早: ${result.dataRange.oldest}`);
      console.log(`      - 最新: ${result.dataRange.newest}`);
    }
    
    // 检查数据是否在累积
    const ageMinutes = (Date.now() - result.timestamp) / (1000 * 60);
    const fileAgeMinutes = (Date.now() - result.lastModified) / (1000 * 60);
    
    if (fileAgeMinutes < ageMinutes) {
      console.log(`   ✅ 文件最近被更新（${fileAgeMinutes.toFixed(1)} 分钟前）`);
    }
    
    // 估算数据密度
    const fillsPerMB = (result.fillsCount / result.fileSize) * (1024 * 1024);
    console.log(`   📊 数据密度: ${fillsPerMB.toFixed(0)} fills/MB`);
  });
  
  // 总结
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n📊 统计摘要:');
  const totalFills = results.reduce((sum, r) => sum + r.fillsCount, 0);
  const totalSize = results.reduce((sum, r) => sum + r.fileSize, 0);
  const avgFills = totalFills / results.length;
  
  console.log(`   - 总地址数: ${results.length}`);
  console.log(`   - 总 Fills 数: ${totalFills.toLocaleString()}`);
  console.log(`   - 平均每个地址: ${avgFills.toFixed(0).toLocaleString()} fills`);
  console.log(`   - 总文件大小: ${formatBytes(totalSize)}`);
  
  // 验证建议
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n💡 验证数据累积的方法:');
  console.log('   1. 记录当前 fills 数量');
  console.log('   2. 等待缓存过期（30分钟）后重新加载地址');
  console.log('   3. 再次运行此脚本，检查 fills 数量是否增加');
  console.log('   4. 如果数量增加，说明数据在累积 ✅');
  console.log('   5. 如果数量减少或不变，说明可能有问题 ⚠️');
  console.log('\n');
}

main();



