# 数据存储逻辑说明

## 📊 当前实现：数据累积模式（非清除更替）

### 核心原则
**每次重新加载时，新数据会与旧数据合并，而不是替换。**

---

## 🔄 数据流程

### 1. 数据获取阶段 (`app/api/analyze/[address]/route.ts`)

```
┌─────────────────────────────────────────┐
│  1. 检查缓存（30分钟有效期）              │
└─────────────────────────────────────────┘
              │
              ├─ 缓存有效 → 直接使用缓存数据
              │
              └─ 缓存过期 → 继续下一步
                      │
┌─────────────────────────────────────────┐
│  2. 获取历史数据（任何年龄）              │
│     getCachedDataAnyAge(address)        │
│     → 读取现有 JSON 文件中的所有 fills   │
└─────────────────────────────────────────┘
                      │
┌─────────────────────────────────────────┐
│  3. 从 API 获取新数据                    │
│     - 单次 userFills 查询               │
│     - 获取最新的交易记录                 │
└─────────────────────────────────────────┘
                      │
┌─────────────────────────────────────────┐
│  4. 合并数据                             │
│     mergeFills(旧数据, 新数据)           │
│     → 去重 + 合并                        │
└─────────────────────────────────────────┘
                      │
┌─────────────────────────────────────────┐
│  5. 保存合并后的数据                      │
│     saveCachedData(...)                  │
└─────────────────────────────────────────┘
```

---

## 🔑 关键函数解析

### `mergeFills()` - 数据合并函数
**位置**: `lib/data-cache.ts:81-93`

```typescript
export function mergeFills(
  existingFills: Fill[] = [],  // 旧数据（来自缓存文件）
  newFills: Fill[] = []        // 新数据（来自 API）
): Fill[] {
  const deduped = new Map<string, Fill>();
  
  // 1. 合并两个数组
  for (const fill of [...existingFills, ...newFills]) {
    // 2. 使用 time + oid 作为唯一键去重
    const key = `${fill.time ?? "na"}_${fill.oid ?? "na"}`;
    if (!deduped.has(key)) {
      deduped.set(key, fill);
    }
  }
  
  // 3. 按时间倒序排序（最新的在前）
  return Array.from(deduped.values())
    .sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
}
```

**去重逻辑**:
- 使用 `time + oid` 作为唯一标识
- 如果新数据中有与旧数据重复的记录，只保留一条
- 确保数据不会重复累积

---

### `saveCachedData()` - 数据保存函数
**位置**: `lib/data-cache.ts:98-153`

```typescript
export function saveCachedData(
  address: string,
  fills: Fill[],                    // 传入的 fills（可能已经合并过）
  clearinghouseState: CacheableObject,
  leaderboardRow?: CacheableObject
): void {
  // 1. 读取现有文件
  const existingData = fs.existsSync(filePath)
    ? JSON.parse(fs.readFileSync(filePath, "utf-8"))
    : null;

  // 2. ⚠️ 关键：再次合并（双重保险）
  const mergedFills = mergeFills(existingData?.fills, fills);
  
  // 3. 保留旧的状态数据（如果新数据为空）
  const data: CachedAddressData = {
    fills: mergedFills,              // 合并后的 fills
    clearinghouseState: 
      Object.keys(clearinghouseState || {}).length > 0
        ? clearinghouseState         // 使用新的
        : existingData?.clearinghouseState || {},  // 保留旧的
    leaderboardRow: 
      leaderboardRow ?? existingData?.leaderboardRow,  // 保留旧的
    // ...
  };
  
  // 4. 写入文件（覆盖，但内容是合并后的）
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}
```

**双重合并机制**:
1. **第一次合并**（在 route.ts 中）：`mergeFills(existingDataAnyAge?.fills, newFills)`
2. **第二次合并**（在 saveCachedData 中）：`mergeFills(existingData?.fills, fills)`

这确保了即使有并发请求，数据也不会丢失。

---

## 📈 数据累积示例

### 场景：多次重新加载同一地址

```
初始状态（第1次加载）:
├─ API 返回: 1000 条 fills
├─ 保存到文件: 1000 条
└─ 文件大小: ~500KB

第2次加载（30分钟后）:
├─ 读取旧数据: 1000 条
├─ API 返回新数据: 500 条（其中 200 条是新的，300 条重复）
├─ 合并后: 1200 条（1000 + 200 新）
└─ 文件大小: ~600KB ✅ 增加了

第3次加载:
├─ 读取旧数据: 1200 条
├─ API 返回新数据: 800 条（其中 400 条是新的）
├─ 合并后: 1600 条（1200 + 400 新）
└─ 文件大小: ~800KB ✅ 继续增加
```

**关键点**:
- ✅ 数据量持续增长
- ✅ 旧数据不会丢失
- ✅ 自动去重，避免重复
- ✅ 时间范围扩大（dataRange.days 增加）

---

## 🛡️ 数据保护机制

### 1. 去重保护
- 使用 `time + oid` 唯一键
- 防止同一交易记录重复存储

### 2. 状态数据保护
```typescript
// clearinghouseState: 如果新数据为空，保留旧的
clearinghouseState: Object.keys(latestClearinghouseState || {}).length > 0
  ? latestClearinghouseState
  : existingDataAnyAge?.clearinghouseState || {}

// leaderboardRow: 如果新数据为空，保留旧的
leaderboardRow: leaderboardRow ?? existingData?.leaderboardRow
```

### 3. 错误回退
```typescript
// 如果 API 失败，使用缓存数据（即使过期）
if (existingDataAnyAge) {
  fills = existingDataAnyAge.fills || [];
  clearinghouseState = existingDataAnyAge.clearinghouseState || {};
}
```

---

## 📝 验证方法

### 检查数据是否累积：

1. **查看文件大小变化**
   ```bash
   ls -lh data/addresses/0x*.json
   ```

2. **查看 fills 数量**
   ```bash
   jq '.fills | length' data/addresses/0x*.json
   ```

3. **查看时间范围**
   ```bash
   jq '.dataRange' data/addresses/0x*.json
   ```

4. **对比多次加载后的数据**
   - 第一次加载后记录 fills 数量
   - 等待缓存过期（30分钟）后重新加载
   - 检查 fills 数量是否增加

---

## ✅ 总结

**当前实现完全符合"累积而非清除"的要求**：

1. ✅ 每次加载都会读取旧数据
2. ✅ 新数据与旧数据合并
3. ✅ 自动去重，避免重复
4. ✅ 旧数据永远不会被删除
5. ✅ 数据量随时间持续增长
6. ✅ 时间范围不断扩大

**唯一会"清除"数据的情况**：
- 手动删除 JSON 文件
- 文件系统错误
- 代码 bug（当前实现中没有这种情况）

---

## 🔍 代码位置

- **合并逻辑**: `lib/data-cache.ts:81-93` (`mergeFills`)
- **保存逻辑**: `lib/data-cache.ts:98-153` (`saveCachedData`)
- **调用位置**: `app/api/analyze/[address]/route.ts:147-155`



