"use client";

import { AIAnalysis } from "@/lib/types";

interface AIAnalysisProps {
  analysis: AIAnalysis;
}

export default function AIAnalysisComponent({ analysis }: AIAnalysisProps) {
  return (
    <div className="space-y-6">
      {/* Profile Section */}
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 rounded-lg p-6 border border-blue-200 dark:border-blue-800">
        <div className="flex items-center gap-3 mb-3">
          <div className="text-2xl">🎯</div>
          <div>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white">
              {analysis.profile.nickname}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 italic">
              {analysis.profile.style}
            </p>
          </div>
        </div>
        <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
          {analysis.profile.summary}
        </p>
      </div>

      {/* Strengths */}
      {analysis.strengths.length > 0 && (
        <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-6 border border-green-200 dark:border-green-800">
          <h4 className="text-lg font-semibold text-green-900 dark:text-green-200 mb-3 flex items-center gap-2">
            <span>✅</span> Key Strengths
          </h4>
          <ul className="space-y-2">
            {analysis.strengths.map((strength, index) => (
              <li
                key={index}
                className="text-green-800 dark:text-green-200 flex items-start gap-2"
              >
                <span className="text-green-600 dark:text-green-400 mt-1">•</span>
                <span>{strength}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Weaknesses */}
      {analysis.weaknesses.length > 0 && (
        <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-6 border border-red-200 dark:border-red-800">
          <h4 className="text-lg font-semibold text-red-900 dark:text-red-200 mb-3 flex items-center gap-2">
            <span>⚠️</span> Critical Weaknesses
          </h4>
          <ul className="space-y-2">
            {analysis.weaknesses.map((weakness, index) => (
              <li
                key={index}
                className="text-red-800 dark:text-red-200 flex items-start gap-2"
              >
                <span className="text-red-600 dark:text-red-400 mt-1">•</span>
                <span>{weakness}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Patterns */}
      {analysis.patterns.length > 0 && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-lg p-6 border border-yellow-200 dark:border-yellow-800">
          <h4 className="text-lg font-semibold text-yellow-900 dark:text-yellow-200 mb-3 flex items-center gap-2">
            <span>🔍</span> Notable Patterns
          </h4>
          <ul className="space-y-2">
            {analysis.patterns.map((pattern, index) => (
              <li
                key={index}
                className="text-yellow-800 dark:text-yellow-200 flex items-start gap-2"
              >
                <span className="text-yellow-600 dark:text-yellow-400 mt-1">•</span>
                <span>{pattern}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Assessment */}
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
        <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
          <span>📊</span> Comprehensive Assessment
        </h4>
        <div className="prose prose-sm dark:prose-invert max-w-none">
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line">
            {analysis.assessment}
          </p>
        </div>
      </div>

      {/* Lessons */}
      {analysis.lessons.length > 0 && (
        <div className="bg-indigo-50 dark:bg-indigo-900/20 rounded-lg p-6 border border-indigo-200 dark:border-indigo-800">
          <h4 className="text-lg font-semibold text-indigo-900 dark:text-indigo-200 mb-3 flex items-center gap-2">
            <span>💡</span> Key Lessons for Traders
          </h4>
          <ul className="space-y-3">
            {analysis.lessons.map((lesson, index) => (
              <li
                key={index}
                className="text-indigo-800 dark:text-indigo-200 flex items-start gap-3"
              >
                <span className="text-indigo-600 dark:text-indigo-400 font-bold mt-1">
                  {index + 1}.
                </span>
                <span>{lesson}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}





