"use client";

import { useState } from "react";

export function ParashaPlayArea({
  intro,
  children,
}: {
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  const [started, setStarted] = useState(false);

  return (
    <div className="space-y-6">
      {!started && intro}
      <div
        onClickCapture={(event) => {
          const target = event.target as HTMLElement | null;
          if (target?.closest("button")) setStarted(true);
        }}
      >
        {children}
      </div>
    </div>
  );
}
