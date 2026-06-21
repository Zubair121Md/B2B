import { create } from "zustand";
import { persist } from "zustand/middleware";

type Market = { id: string; name: string; city: string; address?: string };

type MarketState = {
  markets: Market[];
  selectedMarketId: string | null;
  setMarkets: (markets: Market[]) => void;
  setSelectedMarketId: (id: string | null) => void;
  selectedMarket: () => Market | null;
};

export const useMarketStore = create<MarketState>()(
  persist(
    (set, get) => ({
      markets: [],
      selectedMarketId: null,
      setMarkets: (markets) => {
        const current = get().selectedMarketId;
        const stillValid = current && markets.some((m) => m.id === current);
        set({
          markets,
          selectedMarketId: stillValid ? current : markets[0]?.id ?? null,
        });
      },
      setSelectedMarketId: (id) => set({ selectedMarketId: id }),
      selectedMarket: () => {
        const { markets, selectedMarketId } = get();
        return markets.find((m) => m.id === selectedMarketId) ?? null;
      },
    }),
    { name: "ppf-market" },
  ),
);
