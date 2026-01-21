
import { Chain, Currency, TransactionDirection, WalletTransaction } from '../types';

// Free Public RPC Endpoints
const RPC_URLS: Record<Chain, string> = {
    ETH: 'https://rpc.ankr.com/eth',
    SOL: 'https://rpc.ankr.com/solana',
    MATIC: 'https://rpc.ankr.com/polygon',
    BTC: 'https://blockstream.info/api',
    ADA: 'https://api.koios.rest/api/v1',
};

// CoinGecko IDs for fetching prices
// Binance Symbols Mapping
const BINANCE_PAIRS: Record<string, string> = {
    ETH: 'ETHUSDT',
    BTC: 'BTCUSDT',
    SOL: 'SOLUSDT',
    MATIC: 'POLUSDT', // MATIC migrated to POL
    ADA: 'ADAUSDT',
    USDT: 'USDTUSDT', // Special handling
    USDC: 'USDCUSDT',
};

// Open Exchange Rates API (Free, no key)
const EXCHANGE_RATE_API = 'https://open.er-api.com/v6/latest/USD';

// --- 1. Fetch Prices from Binance (High Limit) ---

export const fetchTokenPrices = async (currency: Currency): Promise<Record<string, { price: number, change24h: number }>> => {
    try {
        // 1. Get Exchange Rate (if not USD)
        let rate = 1;
        if (currency !== 'USD') {
            try {
                const rateRes = await fetch(`${EXCHANGE_RATE_API}?t=${Date.now()}`);
                const rateData = await rateRes.json();
                rate = rateData.rates[currency] || 1;
            } catch (e) {
                console.warn('Error fetching exchange rate, defaulting to 1 USD', e);
            }
        }

        // 2. Fetch Prices from Binance
        // To avoid 400 errors with URL encoding or invalid symbols in the list (e.g. delisted pairs),
        // we fetch all 24hr tickers. This is a larger request but robust.
        const response = await fetch(
            'https://api.binance.com/api/v3/ticker/24hr'
        );

        if (!response.ok) {
            throw new Error(`Binance API error: ${response.status}`);
        }

        const data = await response.json(); // Array of all tickers

        const prices: Record<string, { price: number, change24h: number }> = {};

        // Helper to find symbol by pair
        const getSymbolByPair = (pair: string) => {
            return Object.keys(BINANCE_PAIRS).find(key => BINANCE_PAIRS[key] === pair);
        };

        if (Array.isArray(data)) {
            data.forEach((ticker: any) => {
                const internalSymbol = getSymbolByPair(ticker.symbol);
                if (internalSymbol) {
                    const priceInUsd = parseFloat(ticker.lastPrice);
                    const change = parseFloat(ticker.priceChangePercent);

                    prices[internalSymbol] = {
                        price: priceInUsd * rate,
                        change24h: change
                    };
                }
            });
        }

        // Handle USDT manually (it's ~1 USD)
        if (BINANCE_PAIRS['USDT']) {
            prices['USDT'] = { price: 1 * rate, change24h: 0 };
        }

        return prices;

    } catch (error) {
        console.warn('Error fetching prices from Binance:', error);
        return {};
    }
};


export const fetchTokenHistory = async (symbol: string, currency: Currency, days = 30): Promise<{ timestamp: number, price: number }[]> => {
    try {
        const pair = BINANCE_PAIRS[symbol];
        console.log(`[fetchTokenHistory] Symbol: ${symbol}, Pair: ${pair}, Days: ${days}`);
        if (!pair || pair === 'USDTUSDT') {
            console.log(`[fetchTokenHistory] Skipping ${symbol}`);
            return [];
        }

        // Binance Klines: /api/v3/klines?symbol=BTCUSDT&interval=1d&limit=30
        // Always use daily interval for best chart resolution
        // Binance API limit is 1000 candles max
        const interval = days === 1 ? '1h' : '1d';
        const limit = Math.min(days === 1 ? 24 : days, 1000); // Cap at 1000 (Binance max)

        const url = `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${interval}&limit=${limit}`;
        console.log(`[fetchTokenHistory] Fetching: ${url}`);

        const response = await fetch(url);

        if (!response.ok) {
            console.warn(`[fetchTokenHistory] Binance API error: ${response.status}`);
            throw new Error('Binance API error');
        }

        const data = await response.json();
        console.log(`[fetchTokenHistory] ${symbol} received ${Array.isArray(data) ? data.length : 0} candles`);

        let rate = 1;
        if (currency !== 'USD') {
            try {
                const rateRes = await fetch(`${EXCHANGE_RATE_API}?t=${Date.now()}`);
                const rateData = await rateRes.json();
                rate = rateData.rates[currency] || 1;
            } catch (e) { }
        }

        if (!Array.isArray(data)) return [];

        return data.map((candle: any[]) => ({
            timestamp: candle[0],
            price: parseFloat(candle[4]) * rate
        }));

    } catch (error) {
        console.warn('[fetchTokenHistory] Error:', error);
        return [];
    }
};

// --- 2. Fetch Native Balances from Public RPC (JSON-RPC) ---

export const fetchWalletBalances = async (address: string, chain: Chain) => {
    console.log(`[fetchWalletBalances] Called with chain=${chain}, address=${address.substring(0, 20)}...`);
    try {
        const rpcUrl = RPC_URLS[chain];
        if (!rpcUrl) {
            console.warn(`[fetchWalletBalances] No RPC URL for chain ${chain}`);
            return [];
        }

        let nativeBalance = 0;

        if (chain === 'BTC') {
            console.log(`[BTC Balance] Fetching for ${address.substring(0, 20)}...`);
            const response = await fetch(`${rpcUrl}/address/${address}?t=${Date.now()}`);
            if (!response.ok) throw new Error(`BTC API error: ${response.status}`);
            const data = await response.json();
            const confirmed = (data.chain_stats?.funded_txo_sum || 0) - (data.chain_stats?.spent_txo_sum || 0);
            const mempool = (data.mempool_stats?.funded_txo_sum || 0) - (data.mempool_stats?.spent_txo_sum || 0);
            nativeBalance = (confirmed + mempool) / 1e8;
            console.log(`[BTC Balance] Result: ${nativeBalance} BTC`);
        } else if (chain === 'ADA') {
            // 1. Determine if we can use Stake Address (Account View)
            let searchAddress = address;
            let useAccountEndpoint = address.startsWith('stake');

            if (!useAccountEndpoint) {
                console.log(`[ADA Balance] Resolving stake address for ${address}...`);
                try {
                    const infoRes = await fetch(`${RPC_URLS.ADA}/address_info`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ _addresses: [address] })
                    });
                    if (infoRes.ok) {
                        const infoData = await infoRes.json();
                        if (Array.isArray(infoData) && infoData.length > 0 && infoData[0].stake_address) {
                            searchAddress = infoData[0].stake_address;
                            useAccountEndpoint = true;
                            console.log(`[ADA Balance] Found Stake Address: ${searchAddress}. Switching to Account View.`);
                        } else {
                            console.log('[ADA Balance] No linked stake address found (or fresh address). using UTXO view.');
                        }
                    }
                } catch (e) {
                    console.warn('[ADA Balance] Failed to resolve stake address:', e);
                }
            }

            // 2. Fetch Balance (Account or Address)
            const endpoint = useAccountEndpoint ? `${RPC_URLS.ADA}/account_info` : `${RPC_URLS.ADA}/address_info`;
            const body = useAccountEndpoint
                ? { _stake_addresses: [searchAddress] }
                : { _addresses: [address] }; // Fallback to original address if no stake found

            console.log(`[ADA Balance] Fetching ${endpoint} with body:`, JSON.stringify(body));

            try {
                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'Accept': 'application/json',
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(body)
                });

                if (!response.ok) {
                    const text = await response.text();
                    console.warn(`[ADA Balance] Error ${response.status}: ${text.substring(0, 200)}`);
                    return [{ symbol: chain, balance: 0 }];
                }

                const data = await response.json();

                if (Array.isArray(data) && data.length > 0) {
                    const entry = data[0];
                    // account_info uses 'total_balance' or 'controlled_amount'
                    // address_info uses 'balance'
                    // Safety check for all fields
                    const rawBalance = entry.total_balance ?? entry.controlled_amount ?? entry.balance ?? '0';
                    console.log(`[ADA Balance] Raw balance: ${rawBalance}`);
                    nativeBalance = Number(rawBalance) / 1e6;
                }
            } catch (err) {
                console.error('[ADA Balance] Exception:', err);
                return [{ symbol: chain, balance: 0 }];
            }
        } else if (chain === 'SOL') {
            const response = await fetch(rpcUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 1,
                    method: 'getBalance',
                    params: [address]
                })
            });
            const data = await response.json();
            if (data.result?.value) {
                nativeBalance = data.result.value / 1e9;
            }
        } else if (chain === 'ETH') {
            try {
                const response = await fetch(
                    `https://eth.blockscout.com/api?module=account&action=balance&address=${address}&tag=latest&t=${Date.now()}`
                );
                const data = await response.json();
                if (data.status === '1' && data.result) {
                    nativeBalance = Number(data.result) / 1e18;
                }
            } catch (e) {
                console.warn('ETH Balance error:', e);
            }
        } else {
            // Default (MATIC, etc.) use Ankr RPC
            const response = await fetch(rpcUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 1,
                    method: 'eth_getBalance',
                    params: [address, 'latest']
                })
            });
            const data = await response.json();
            if (data.result) {
                nativeBalance = parseInt(data.result, 16) / 1e18;
            }
        }

        return [
            {
                symbol: chain,
                balance: nativeBalance
            }
        ];

    } catch (error) {
        console.error(`Error fetching balance for ${chain}:`, error);
        return [];
    }
};

const parseBlockscoutTxs = (address: string, chain: Chain, data: any): WalletTransaction[] => {
    if (!data?.result || data.status !== '1') return [];
    return data.result.map((tx: any) => {
        const value = Number(tx.value || 0) / 1e18;
        const from = (tx.from || '').toLowerCase();
        const to = (tx.to || '').toLowerCase();
        const direction = from === address.toLowerCase() ? 'out' : to === address.toLowerCase() ? 'in' : 'unknown';
        return {
            id: tx.hash,
            hash: tx.hash,
            timestamp: Number(tx.timeStamp || tx.timestamp || 0),
            symbol: chain,
            amount: value,
            direction,
            chain,
        };
    });
};

const parseBlockstreamTxs = (address: string, data: any[]): WalletTransaction[] => {
    if (!Array.isArray(data)) return [];
    return data.map((tx: any) => {
        const received = tx.vout
            ?.filter((out: any) => out.scriptpubkey_address === address)
            .reduce((sum: number, out: any) => sum + (out.value || 0), 0) || 0;
        const sent = tx.vin
            ?.filter((vin: any) => vin.prevout?.scriptpubkey_address === address)
            .reduce((sum: number, vin: any) => sum + (vin.prevout?.value || 0), 0) || 0;
        const net = (received - sent) / 1e8;
        const direction = (net >= 0 ? 'in' : 'out') as TransactionDirection;
        return {
            id: tx.txid,
            hash: tx.txid,
            timestamp: tx.status?.block_time || 0,
            symbol: 'BTC',
            amount: Math.abs(net),
            direction,
            chain: 'BTC',
        };
    });
};

const parseSolanaSignatures = (data: any): { signature: string; blockTime: number }[] => {
    if (!Array.isArray(data?.result)) return [];
    return data.result.map((sig: any) => ({
        signature: sig.signature,
        blockTime: sig.blockTime || 0,
    }));
};

const parseKoiosTxs = (data: any): { hash: string; timestamp: number }[] => {
    if (!Array.isArray(data)) return [];
    return data.map((tx: any) => ({
        hash: tx.tx_hash || tx.hash,
        timestamp: Number(tx.block_time || 0),
    }));
};

const extractKoiosAddress = (entry: any): string | null => {
    if (!entry) return null;
    if (typeof entry.payment_addr === 'string') return entry.payment_addr;
    if (entry.payment_addr?.bech32) return entry.payment_addr.bech32;
    if (entry.stake_addr) return entry.stake_addr;
    if (entry.stake_address) return entry.stake_address;
    if (entry.address) return entry.address;
    if (entry.addr) return entry.addr;
    return null;
};

const extractKoiosValue = (entry: any): number => {
    const raw = entry?.value ?? entry?.amount ?? entry?.lovelace ?? entry?.coin ?? 0;
    const parsed = typeof raw === 'string' ? Number(raw) : Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
};

const computeKoiosNet = (txInfo: any, targetAddress: string): number => {
    const inputs = Array.isArray(txInfo?.inputs) ? txInfo.inputs : [];
    const outputs = Array.isArray(txInfo?.outputs) ? txInfo.outputs : [];
    const isStake = targetAddress.startsWith('stake');

    const checkMatch = (entry: any) => {
        if (!entry) return false;
        if (isStake) {
            return entry.stake_addr === targetAddress;
        } else {
            // Check payment_addr.bech32 or payment_addr string
            const pAddr = entry.payment_addr?.bech32 || (typeof entry.payment_addr === 'string' ? entry.payment_addr : null);
            return pAddr === targetAddress;
        }
    };

    const extractVal = (entry: any) => {
        // value is string in Lovelace
        return Number(entry.value || 0);
    };

    const inputTotal = inputs.reduce((sum: number, input: any) => {
        if (checkMatch(input)) {
            return sum + extractVal(input);
        }
        return sum;
    }, 0);

    const outputTotal = outputs.reduce((sum: number, output: any) => {
        if (checkMatch(output)) {
            return sum + extractVal(output);
        }
        return sum;
    }, 0);

    return outputTotal - inputTotal;
};

const fetchSolanaTransactions = async (address: string): Promise<WalletTransaction[]> => {
    const response = await fetch(RPC_URLS.SOL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getSignaturesForAddress',
            params: [address, { limit: 20 }]
        })
    });
    const data = await response.json();
    const signatures = parseSolanaSignatures(data);
    if (signatures.length === 0) return [];

    const txResults = await Promise.all(signatures.map(async (sig) => {
        try {
            const txResponse = await fetch(RPC_URLS.SOL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 1,
                    method: 'getTransaction',
                    params: [sig.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]
                })
            });
            const txData = await txResponse.json();
            const tx = txData.result;
            if (!tx?.transaction?.message?.accountKeys || !tx?.meta) {
                return {
                    id: sig.signature,
                    hash: sig.signature,
                    timestamp: sig.blockTime || 0,
                    symbol: 'SOL',
                    amount: 0,
                    direction: 'unknown' as TransactionDirection,
                    chain: 'SOL' as Chain,
                };
            }

            const accountKeys = tx.transaction.message.accountKeys;
            const index = accountKeys.findIndex((key: any) =>
                typeof key === 'string' ? key === address : key.pubkey === address
            );
            if (index < 0) {
                return {
                    id: sig.signature,
                    hash: sig.signature,
                    timestamp: sig.blockTime || 0,
                    symbol: 'SOL',
                    amount: 0,
                    direction: 'unknown' as TransactionDirection,
                    chain: 'SOL' as Chain,
                };
            }

            const pre = tx.meta.preBalances?.[index] ?? 0;
            const post = tx.meta.postBalances?.[index] ?? 0;
            const delta = (post - pre) / 1e9;
            const direction = (delta >= 0 ? 'in' : 'out') as TransactionDirection;

            return {
                id: sig.signature,
                hash: sig.signature,
                timestamp: tx.blockTime || sig.blockTime || 0,
                symbol: 'SOL',
                amount: Math.abs(delta),
                direction,
                chain: 'SOL',
            };
        } catch (error) {
            return {
                id: sig.signature,
                hash: sig.signature,
                timestamp: sig.blockTime || 0,
                symbol: 'SOL',
                amount: 0,
                direction: 'unknown',
                chain: 'SOL',
            };
        }
    }));

    return txResults;
};

export const fetchWalletTransactions = async (address: string, chain: Chain): Promise<WalletTransaction[]> => {
    try {
        if (chain === 'ETH') {
            const response = await fetch(
                `https://eth.blockscout.com/api?module=account&action=txlist&address=${address}&sort=desc&t=${Date.now()}`
            );
            const data = await response.json();
            return parseBlockscoutTxs(address, chain, data).slice(0, 100);
        }
        if (chain === 'MATIC') {
            const response = await fetch(
                `https://polygon.blockscout.com/api?module=account&action=txlist&address=${address}&sort=desc&t=${Date.now()}`
            );
            const data = await response.json();
            return parseBlockscoutTxs(address, chain, data).slice(0, 100);
        }
        if (chain === 'BTC') {
            const response = await fetch(`https://blockstream.info/api/address/${address}/txs?t=${Date.now()}`);
            const data = await response.json();
            return parseBlockstreamTxs(address, data).slice(0, 20);
        }
        if (chain === 'SOL') {
            return await fetchSolanaTransactions(address);
        }
        if (chain === 'ADA') {
            // 1. Resolve Stake Address if possible
            let searchAddress = address;
            let useAccountEndpoint = address.startsWith('stake');

            if (!useAccountEndpoint) {
                try {
                    const infoRes = await fetch(`${RPC_URLS.ADA}/address_info`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ _addresses: [address] })
                    });
                    if (infoRes.ok) {
                        const infoData = await infoRes.json();
                        if (Array.isArray(infoData) && infoData.length > 0 && infoData[0].stake_address) {
                            searchAddress = infoData[0].stake_address;
                            useAccountEndpoint = true;
                            console.log(`[ADA Txs] Switching to Stake Address: ${searchAddress}`);
                        }
                    }
                } catch (e) {
                    // Ignore resolution error, fallback to address_txs
                }
            }

            let data: any = null;

            if (useAccountEndpoint) {
                // account_txs uses GET with query parameter
                const url = `${RPC_URLS.ADA}/account_txs?_stake_address=${encodeURIComponent(searchAddress)}`;
                console.log(`[ADA Txs] Fetching GET ${url}`);
                const response = await fetch(url);
                if (!response.ok) {
                    const text = await response.text();
                    console.warn(`[ADA Txs] Error ${response.status}: ${text.substring(0, 200)}`);
                    return [];
                }
                data = await response.json();
            } else {
                // address_txs uses POST with body
                const url = `${RPC_URLS.ADA}/address_txs`;
                console.log(`[ADA Txs] Fetching POST ${url}`);
                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Accept': 'application/json',
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ _addresses: [address] })
                });
                if (!response.ok) {
                    const text = await response.text();
                    console.warn(`[ADA Txs] Error ${response.status}: ${text.substring(0, 200)}`);
                    return [];
                }
                data = await response.json();
            }

            console.log(`[ADA Txs] URL: ${useAccountEndpoint ? 'ACCOUNT' : 'ADDRESS'}, Count: ${Array.isArray(data) ? data.length : 0}`);

            if (Array.isArray(data) && data.length > 0) {
                // Check parsing
                const parsed = parseKoiosTxs(data);
                if (parsed.length > 0) {
                    console.log(`[ADA Txs] First parsed: ${new Date(parsed[0].timestamp * 1000).toISOString()}`);
                    console.log(`[ADA Txs] Last parsed: ${new Date(parsed[parsed.length - 1].timestamp * 1000).toISOString()}`);
                }
            }

            // Increase limit to capture more history
            const baseTxs = parseKoiosTxs(data).slice(0, 1000);
            if (baseTxs.length === 0) return [];

            const txInfoResponse = await fetch(`${RPC_URLS.ADA}/tx_info`, {
                method: 'POST',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                    'User-Agent': 'LongMenApp'
                },
                body: JSON.stringify({
                    _tx_hashes: baseTxs.map((tx) => tx.hash)
                })
            });

            if (!txInfoResponse.ok) {
                const text = await txInfoResponse.text();
                console.warn(`ADA tx_info error ${txInfoResponse.status}: ${text.substring(0, 100)}`);
                return baseTxs.map((tx) => ({
                    id: tx.hash,
                    hash: tx.hash,
                    timestamp: tx.timestamp,
                    symbol: 'ADA',
                    amount: 0,
                    direction: 'unknown' as TransactionDirection,
                    chain: 'ADA',
                }));
            }

            const txInfoData = await txInfoResponse.json();
            const txInfoMap = new Map<string, any>();
            if (Array.isArray(txInfoData)) {
                txInfoData.forEach((info) => {
                    if (info?.tx_hash) {
                        txInfoMap.set(info.tx_hash, info);
                    }
                });
            }

            return baseTxs.map((tx) => {
                const info = txInfoMap.get(tx.hash);
                // Use searchAddress (which might be the Stake Address) to compute net change for the whole account
                const net = info ? computeKoiosNet(info, searchAddress) : 0;
                const direction: 'in' | 'out' = net >= 0 ? 'in' : 'out';
                return {
                    id: tx.hash,
                    hash: tx.hash,
                    timestamp: tx.timestamp,
                    symbol: 'ADA',
                    amount: Math.abs(net) / 1e6,
                    direction,
                    chain: 'ADA',
                };
            });
        }
        return [];
    } catch (error) {
        console.warn(`Error fetching transactions for ${chain}:`, error);
        return [];
    }
};
