'use client';

import { useAppStore } from '@/stores/app-store';
import { Cpu, Coins, MapPin } from 'lucide-react';

export function StatusBar() {
  const { currentSessionId, sessionInfo } = useAppStore();

  return (
    <footer className="h-7 flex items-center justify-between px-4 text-xs text-muted-foreground border-t border-border glass" style={{ borderRadius: 0 }}>
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-1">
          <Cpu className="h-3 w-3" />
          ArcWeaver
        </span>
        {sessionInfo.modelName && (
          <span className="flex items-center gap-1">
            <Coins className="h-3 w-3" />
            {sessionInfo.modelName}
          </span>
        )}
      </div>
      <div className="flex items-center gap-4">
        {currentSessionId && (
          <>
            {sessionInfo.locationName && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {sessionInfo.locationName}
              </span>
            )}
            {sessionInfo.tokenCount > 0 && (
              <span className="flex items-center gap-1">
                Tokens: {sessionInfo.tokenCount}
              </span>
            )}
          </>
        )}
      </div>
    </footer>
  );
}
