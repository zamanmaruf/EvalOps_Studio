"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis } from "recharts";

interface MetricDeltaEntry {
  name: string;
  delta: number;
  fill: string;
}

export default function DiffChart({
  metricDeltaData,
}: {
  metricDeltaData: MetricDeltaEntry[];
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted || metricDeltaData.length === 0) return null;

  return (
    <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
      <h3 className="text-sm font-medium text-slate-200">Baseline vs candidate (per metric)</h3>
      <div className="h-48 w-full max-w-md">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={metricDeltaData} layout="vertical" margin={{ left: 80 }}>
            <XAxis type="number" tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <YAxis type="category" dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} width={80} />
            <Bar dataKey="delta" radius={[0, 4, 4, 0]}>
              {metricDeltaData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
