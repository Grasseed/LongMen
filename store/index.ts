import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import i18n from '../i18n';
import { fetchTokenHistory, fetchTokenPrices, fetchWalletBalances, fetchWalletTransactions } from '../services/api';
import { AppSettings, Asset, Currency, Snapshot, Wallet, WalletTransaction } from '../types';

// Using AsyncStorage for Expo Go compatibility
// In a production build with Dev Client, we can switch back to MMKV for performance
export const storage = AsyncStorage;

const zustandStorage = {
    setItem: (name: string, value: string) => {
        return storage.setItem(name, value);
    },
    getItem: (name: string) => {
        return storage.getItem(name);
    },
    removeItem: (name: string) => {
        return storage.removeItem(name);
    },
};

interface AppState {
    // Settings
    settings: AppSettings;
    setCurrency: (currency: Currency) => void;
    setLanguage: (lang: 'en' | 'zh-Hant') => void;
    togglePrivacyMode: () => void;

    // Wallets
    wallets: Wallet[];
    addWallet: (wallet: Wallet) => void;
    removeWallet: (id: string) => void;

    // Assets Data
    assets: Asset[]; // Aggregated assets
    prices: Record<string, { price: number, change24h: number }>;
    snapshots: Snapshot[];
    transactions: Record<string, WalletTransaction[]>;
    priceHistory: Record<string, { timestamp: number, price: number }[]>;
    isLoading: boolean;
    refreshData: () => Promise<void>;
    fetchAssetHistory: (symbol: string, days?: number) => Promise<void>;
    recalculateHistory: () => Promise<void>;
}

export const useStore = create<AppState>()(
    persist(
        (set, get) => ({
            settings: {
                currency: 'USD',
                language: (i18n.locale as 'en' | 'zh-Hant') || 'en',
                isPrivacyMode: false,
            },
            setCurrency: (currency) => {
                set((state) => ({ settings: { ...state.settings, currency } }));
                get().refreshData(); // Refresh prices on currency change
            },
            setLanguage: (language) =>
                set((state) => ({ settings: { ...state.settings, language } })),
            togglePrivacyMode: () =>
                set((state) => ({
                    settings: { ...state.settings, isPrivacyMode: !state.settings.isPrivacyMode },
                })),

            wallets: [],
            addWallet: (wallet) => {
                set((state) => ({ wallets: [...state.wallets, wallet] }));
                get().refreshData(); // Fetch data for new wallet
            },
            removeWallet: (id) => {
                set((state) => ({
                    wallets: state.wallets.filter((w) => w.id !== id),
                }));
                get().refreshData(); // Re-calculate assets
            },

            assets: [],
            prices: {},
            snapshots: [],
            transactions: {},
            priceHistory: {},
            isLoading: false,
            refreshData: async () => {
                const { wallets, settings } = get();
                set({ isLoading: true });

                try {
                    // 1. Fetch Prices
                    const newPrices = await fetchTokenPrices(settings.currency);

                    // 2. Fetch Balances for all wallets
                    // In a real app, use Promise.allSettled or batch requests
                    let allAssets: Asset[] = [];

                    const nextTransactions: Record<string, WalletTransaction[]> = {};

                    const assetsMap = new Map<string, Asset>();

                    for (const wallet of wallets) {
                        const balances = await fetchWalletBalances(wallet.address, wallet.chain);
                        const txs = await fetchWalletTransactions(wallet.address, wallet.chain);
                        nextTransactions[wallet.id] = txs;

                        balances.forEach(b => {
                            const priceData = newPrices[b.symbol];
                            const price = priceData ? priceData.price : 0;
                            const change24h = priceData ? priceData.change24h : 0;
                            const value = b.balance * price;

                            const existing = assetsMap.get(b.symbol);
                            if (existing) {
                                existing.balance += b.balance;
                                existing.value += value;
                            } else {
                                assetsMap.set(b.symbol, {
                                    symbol: b.symbol,
                                    balance: b.balance,
                                    price: price, // Unit price is constant
                                    value: value,
                                    chain: wallet.chain, // This might be ambiguous if same symbol on multiple chains, but for now ok
                                    change24h: change24h
                                });
                            }
                        });
                    }

                    allAssets = Array.from(assetsMap.values());

                    const totalValue = allAssets.reduce((acc, asset) => acc + asset.value, 0);
                    const bySymbol: Record<string, number> = {};
                    allAssets.forEach((asset) => {
                        bySymbol[asset.symbol] = (bySymbol[asset.symbol] || 0) + asset.value;
                    });
                    const today = new Date().toISOString().split('T')[0];

                    set((state) => {
                        const nextSnapshots = [...state.snapshots];
                        if (wallets.length > 0) {
                            const existingIndex = nextSnapshots.findIndex(
                                (snapshot) => snapshot.date === today && snapshot.currency === settings.currency
                            );
                            const nextSnapshot: Snapshot = {
                                date: today,
                                totalValue,
                                currency: settings.currency,
                                bySymbol,
                            };
                            if (existingIndex >= 0) {
                                nextSnapshots[existingIndex] = nextSnapshot;
                            } else {
                                nextSnapshots.push(nextSnapshot);
                            }
                        }

                        return {
                            assets: allAssets,
                            prices: newPrices,
                            snapshots: nextSnapshots,
                            transactions: nextTransactions,
                        };
                    });

                } catch (error) {
                    console.error('Failed to refresh data', error);
                } finally {
                    set({ isLoading: false });
                    // Trigger history recalculation in background
                    get().recalculateHistory();
                }
            },
            recalculateHistory: async () => {
                const { assets, transactions, settings, fetchAssetHistory, priceHistory } = get();
                const days = 1000; // Fetch maximum historical data (Binance limit)

                // 1. Ensure we have sufficient price history for all assets
                const assetSymbols = assets.map(a => a.symbol);
                for (const symbol of assetSymbols) {
                    const existingHistory = priceHistory[symbol];
                    // Re-fetch if no history or insufficient data
                    if (!existingHistory || existingHistory.length < days * 0.9) {
                        console.log(`[History] Fetching history for ${symbol} (current: ${existingHistory?.length || 0}, need: ${days})...`);
                        await fetchAssetHistory(symbol, days);
                    }
                }

                // Refresh state to get latest priceHistory
                const currentPriceHistory = get().priceHistory;

                // 2. Build daily snapshots
                const dailyValues = new Map<string, number>(); // date -> total value
                const now = new Date();

                // Initialize map for last 1000 days (max history)
                for (let i = 0; i < days; i++) {
                    const d = new Date();
                    d.setDate(now.getDate() - i);
                    const dateStr = d.toISOString().split('T')[0];
                    dailyValues.set(dateStr, 0);
                }

                // 3. For each asset, calculate daily value
                for (const asset of assets) {
                    const symbol = asset.symbol;
                    const history = currentPriceHistory[symbol] || [];

                    if (history.length === 0) {
                        console.warn(`[History] No history found for ${symbol}`);
                    }

                    const assetTxs = Object.values(transactions).flat().filter(tx => tx.symbol === symbol);

                    // Current balance is the starting point (working backwards)
                    let currentBalance = asset.balance;

                    // Sort history descending (newest first) to match backward iteration
                    // Actually, easiest is to just calculate balance for each day 
                    // by checking txs that happened AFTER that day and reversing them from current.

                    // Map dates to prices for quick lookup
                    const priceMap = new Map<string, number>();
                    history.forEach(h => {
                        if (!h || !h.timestamp) return;
                        try {
                            const dateStr = new Date(h.timestamp).toISOString().split('T')[0];
                            priceMap.set(dateStr, h.price);
                        } catch (e) {
                            console.warn('Invalid history timestamp:', h.timestamp);
                        }
                    });

                    // Iterate days backwards (Today -> 30 days ago)
                    for (let i = 0; i < days; i++) {
                        const d = new Date();
                        d.setDate(now.getDate() - i);
                        const dateStr = d.toISOString().split('T')[0];

                        // Find transactions that happened on this specific day (to adjust for next iteration efficiently)
                        // Or simpler: Balance at end of Day X = CurrentBalance - (Sum of Txs after Day X)
                        // Let's use: Balance(Day X) = CurrentBalance - (Txs between Now and Day X end)

                        // Txs happening AFTER this day (future relative to this day) need to be reversed
                        // Filter txs where txDate > dateStr (end of day)
                        const relevantTxs = assetTxs.filter(tx => {
                            const txDate = new Date(tx.timestamp).toISOString().split('T')[0];
                            return txDate > dateStr;
                        });

                        let balanceAtDate = currentBalance;
                        for (const tx of relevantTxs) {
                            if (tx.direction === 'in') balanceAtDate -= tx.amount;
                            if (tx.direction === 'out') balanceAtDate += tx.amount;
                        }

                        // Prevent negative balances due to missing history data
                        if (balanceAtDate < 0) balanceAtDate = 0;

                        const priceAtDate = priceMap.get(dateStr) || asset.price; // Fallback to current price
                        const valueAtDate = balanceAtDate * priceAtDate;

                        dailyValues.set(dateStr, (dailyValues.get(dateStr) || 0) + valueAtDate);
                    }
                }

                // 4. Convert map to snapshots array
                const newSnapshots: Snapshot[] = Array.from(dailyValues.entries())
                    .map(([date, totalValue]) => ({
                        date,
                        totalValue,
                        currency: settings.currency,
                        bySymbol: {} // Optional for chart
                    }))
                    .sort((a, b) => a.date.localeCompare(b.date));

                if (newSnapshots.length > 0) {
                    set({ snapshots: newSnapshots });
                }
            },
            fetchAssetHistory: async (symbol, days = 30) => {
                const { settings } = get();
                console.log(`[fetchAssetHistory] Fetching ${symbol} for ${days} days...`);

                const history = await fetchTokenHistory(symbol, settings.currency, days);
                console.log(`[fetchAssetHistory] ${symbol} got ${history.length} data points`);

                set((state) => ({
                    priceHistory: { ...state.priceHistory, [symbol]: history },
                }));
            },
        }),
        {
            name: 'longmen-storage',
            storage: createJSONStorage(() => zustandStorage),
        }
    )
);
