"use client";

import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";

interface PassFailEntry {
  name: string;
  value: number;
  fill: string;
}

interface ScoreBucket {
  range: string;
  count: number;
  fill: string;
}

export default function EvalRunCharts({
  passFailData,
  scoreBuckets,
}: {
  passFailData: PassFailEntry[];
  scoreBuckets: ScoreBucket[];
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const showScoreDist = scoreBuckets.some((b) => b.count > 0);
  if (!mounted) return null;

  return (
    <>
      {passFailData.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-white">Pass / Fail</h2>
          <div className="h-48 w-full max-w-xs">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={passFailData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={60}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {passFailData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {showScoreDist && (
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-white">Score Distribution</h2>
          <div className="h-48 w-full max-w-md">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreBuckets}>
                <XAxis dataKey="range" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {scoreBuckets.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </>
  );
}
