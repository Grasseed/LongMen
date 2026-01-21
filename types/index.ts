export type Chain = 'ETH' | 'SOL' | 'MATIC' | 'BTC' | 'ADA';

export interface Wallet {
    id: string;
    address: string;
    chain: Chain;
    name?: string;
    color?: string; // For UI customization
}

export type Currency = 'USD' | 'TWD' | 'HKD' | 'JPY';

export interface AppSettings {
    currency: Currency;
    language: 'en' | 'zh-Hant';
    isPrivacyMode: boolean;
}

export interface Asset {
    symbol: string;
    balance: number;
    price: number;
    value: number; // balance * price
    chain: Chain;
    change24h?: number;
}

export interface Snapshot {
    date: string; // YYYY-MM-DD
    totalValue: number;
    currency: Currency;
    bySymbol?: Record<string, number>;
}

export type TransactionDirection = 'in' | 'out' | 'unknown';

export interface WalletTransaction {
    id: string;
    hash: string;
    timestamp: number;
    symbol: string;
    amount: number;
    direction: TransactionDirection;
    chain: Chain;
}
