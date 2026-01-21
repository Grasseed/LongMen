import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Dimensions, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, H1, H3, Text, XStack, YStack } from 'tamagui';
import { AnimatedBackground } from '../../components/AnimatedBackground';
import { GlassCard } from '../../components/GlassCard';
import { LineChart } from '../../components/LineChart'; // Updated component
import { IconSymbol } from '../../components/ui/icon-symbol';
import i18n from '../../i18n';
import { useStore } from '../../store';
import { formatCurrency } from '../../utils/currency';

type TimeRange = '1D' | '1W' | '1M' | '1Y' | 'ALL';

export default function AssetDetailScreen() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const width = Dimensions.get('window').width;
    const { assets, settings, transactions, wallets, priceHistory, fetchAssetHistory } = useStore();

    const symbol = (typeof id === 'string' ? id : 'BTC').toUpperCase();
    const [selectedRange, setSelectedRange] = useState<TimeRange>('1M');
    const [scrubbingPoint, setScrubbingPoint] = useState<{ timestamp: number, value: number } | null>(null);

    // 0. Ensure History Data Exists (fetch max history for charts)
    useEffect(() => {
        fetchAssetHistory(symbol, 1000); // Fetch up to 1000 days for full history
    }, [symbol, fetchAssetHistory]);

    // 1. Live Asset Data
    const assetData = assets.filter(a => a.symbol === symbol);
    const totalBalance = assetData.reduce((acc, curr) => acc + curr.balance, 0);
    const apiPrice = assetData.length > 0 ? assetData[0].price : 0;
    const change24h = assetData.length > 0 ? (assetData[0].change24h || 0) : 0;
    const totalValue = totalBalance * apiPrice;

    const symbolTransactions = useMemo(() => {
        const matchingWallets = wallets.filter((wallet) => wallet.chain === symbol);
        const allTransactions = matchingWallets.flatMap((wallet) => transactions[wallet.id] || []);
        return allTransactions
            .filter((tx) => tx.symbol === symbol && tx.timestamp)
            .sort((a, b) => b.timestamp - a.timestamp);
    }, [transactions, wallets, symbol]);

    const buildBalanceHistory = useMemo(() => {
        // Start from current total balance
        let runningBalance = totalBalance;

        // DEBUG: Log transaction info
        console.log(`[Balance History] Symbol: ${symbol}, Total Txs: ${symbolTransactions.length}`);
        const nonZeroAmountTxs = symbolTransactions.filter(tx => tx.amount > 0);
        console.log(`[Balance History] Txs with amount > 0: ${nonZeroAmountTxs.length}`);
        if (symbolTransactions.length > 0) {
            const oldest = symbolTransactions[symbolTransactions.length - 1];
            const newest = symbolTransactions[0];
            console.log(`[Balance History] Newest tx: ${new Date(newest.timestamp * 1000).toISOString()}, amount: ${newest.amount}`);
            console.log(`[Balance History] Oldest tx: ${new Date(oldest.timestamp * 1000).toISOString()}, amount: ${oldest.amount}`);
        }

        // Map dates to net change
        const netByDate = new Map<string, number>();
        let totalIn = 0;
        let totalOut = 0;
        symbolTransactions.forEach((tx) => {
            if (!tx.timestamp || !tx.amount) return;
            const date = new Date(tx.timestamp * 1000).toISOString().slice(0, 10);
            const delta = tx.direction === 'in' ? tx.amount : tx.direction === 'out' ? -tx.amount : 0;
            if (tx.direction === 'in') totalIn += tx.amount;
            if (tx.direction === 'out') totalOut += tx.amount;
            netByDate.set(date, (netByDate.get(date) || 0) + delta);
        });
        console.log(`[Balance History] Total IN: ${totalIn.toFixed(2)}, Total OUT: ${totalOut.toFixed(2)}, Net: ${(totalIn - totalOut).toFixed(2)}, Current Balance: ${totalBalance.toFixed(2)}`);

        // We need a continuous timeline.
        // Let's generate points for every day in the max range (e.g. 1 Year) or dynamic based on transactions.
        // But priceHistory is our time anchor.

        // Create a lookup for balance at the END of each day.
        const balanceAtEndOfDate = new Map<string, number>();
        const today = new Date();

        // We iterate backwards from today (1000 days to match price history)
        for (let i = 0; i < 1000; i++) {
            const d = new Date();
            d.setDate(today.getDate() - i);
            const dateStr = d.toISOString().slice(0, 10);

            // The balance at end of this day is `runningBalance`.
            // Then we subtract the net change of this day to prepare for the previous day.
            balanceAtEndOfDate.set(dateStr, Math.max(0, runningBalance));

            const change = netByDate.get(dateStr) || 0;
            runningBalance -= change;
        }

        return balanceAtEndOfDate;
    }, [symbolTransactions, totalBalance]);

    // 2. Chart Data (Value History = Balance * Price)
    const chartData = useMemo(() => {
        const history = priceHistory[symbol];
        if (!history || history.length === 0) return [];

        let days = 30;
        switch (selectedRange) {
            case '1D': days = 7; break;   // Daily view: last 7 days
            case '1W': days = 30; break;  // Weekly view: last 30 days
            case '1M': days = 90; break;  // Monthly view: last 90 days
            case '1Y': days = 365; break; // Yearly view: last 365 days
            case 'ALL': days = 1000; break; // All available history (Binance max ~2.7 years)
        }

        const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

        const rawData = history
            .filter(h => h.timestamp >= cutoff)
            .map(h => {
                const dateStr = new Date(h.timestamp).toISOString().slice(0, 10);
                const balance = buildBalanceHistory.get(dateStr) ?? totalBalance;
                return {
                    timestamp: h.timestamp,
                    value: balance * h.price
                };
            })
            .sort((a, b) => a.timestamp - b.timestamp);

        // Filter out leading zeros (days before the first transaction/holding)
        // Find first index where value > 0
        const firstNonZeroIndex = rawData.findIndex(d => d.value > 0);

        if (firstNonZeroIndex === -1) return []; // All zeros

        // Keep one zero point before the first non-zero for a nice "lift off" effect, if possible
        const startIndex = Math.max(0, firstNonZeroIndex - 1);

        return rawData.slice(startIndex);
    }, [priceHistory, symbol, selectedRange, buildBalanceHistory, totalBalance]);

    // 3. Dynamic Display Values (Scrubbing vs Default)
    // Show Value (Net Worth)
    const displayValue = scrubbingPoint ? scrubbingPoint.value : (totalBalance * apiPrice);

    // Attempt to show balance at that point too?
    const scrubbingDateStr = scrubbingPoint ? new Date(scrubbingPoint.timestamp).toISOString().slice(0, 10) : null;
    const displayAmount = scrubbingPoint
        ? (buildBalanceHistory.get(scrubbingDateStr!) ?? totalBalance)
        : totalBalance;

    // Calculate 24h change relevant to the view? 
    // Or just stick to the API's 24h change? 
    // Stick to API 24h change for the main "Latest" view. 
    // When scrubbing, we don't show change, just absolute value and date.

    const displayDate = useMemo(() => {
        if (scrubbingPoint) {
            return new Date(scrubbingPoint.timestamp).toLocaleString(settings.language === 'zh-Hant' ? 'zh-TW' : 'en-US', {
                month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            });
        }
        return i18n.t('latest_balance') || 'Latest Balance';
    }, [scrubbingPoint, settings.language]);


    if (assetData.length === 0) {
        return (
            <>
                <AnimatedBackground />
                <SafeAreaView style={{ flex: 1 }}>
                    <YStack flex={1} justifyContent="center" alignItems="center" space="$4">
                        <Text color="white">{i18n.t('asset_not_found')}</Text>
                        <Button onPress={() => router.back()}>{i18n.t('go_back')}</Button>
                    </YStack>
                </SafeAreaView>
            </>
        );
    }

    return (
        <>
            <AnimatedBackground />
            <Stack.Screen options={{ headerShown: false }} />
            <SafeAreaView style={{ flex: 1 }}>
                <ScrollView scrollEnabled={!scrubbingPoint}>
                    {/* Disable scroll when scrubbing chart */}

                    <YStack padding="$4" space="$4">

                        {/* Header */}
                        <XStack alignItems="center" marginBottom="$2">
                            <Pressable onPress={() => router.back()} style={{ padding: 10 }}>
                                <IconSymbol name="chevron.left" size={24} color="white" />
                            </Pressable>
                            <Text color="white" fontSize={18} fontWeight="600" marginLeft="$2">{symbol}</Text>
                        </XStack>

                        {/* Hero Section: Dynamic Price & Date */}
                        <YStack space="$1" paddingHorizontal="$2">
                            <Text color="$gray9" fontSize={14}>{displayDate}</Text>
                            <H1 color="white" fontSize={38} fontWeight="bold">
                                {formatCurrency(displayValue, settings.currency)}
                            </H1>
                            <Text color="$gray11" fontSize={16}>
                                {displayAmount.toFixed(6)} {symbol}
                            </Text>

                            {!scrubbingPoint && (
                                <XStack alignItems="center" space="$2" backgroundColor={change24h >= 0 ? "rgba(20, 241, 149, 0.1)" : "rgba(255, 85, 85, 0.1)"} alignSelf="flex-start" paddingHorizontal="$2" paddingVertical="$1" borderRadius="$2">
                                    <Text color={change24h >= 0 ? "$green10" : "$red10"} fontWeight="bold">
                                        {change24h >= 0 ? '+' : ''}{change24h.toFixed(2)}%
                                    </Text>
                                    <IconSymbol name={change24h >= 0 ? "arrow.up.right" : "arrow.down.right"} size={12} color={change24h >= 0 ? "#14F195" : "#FF5555"} />
                                </XStack>
                            )}
                        </YStack>

                        {/* Chart Area */}
                        <YStack height={260} justifyContent="center" marginTop="$4">
                            {chartData.length > 0 ? (
                                <LineChart
                                    data={chartData}
                                    width={width - 32}
                                    height={220}
                                    color={change24h >= 0 ? '#14F195' : '#FF5555'}
                                    onPointSelected={setScrubbingPoint}
                                />
                            ) : (
                                <YStack flex={1} justifyContent="center" alignItems="center">
                                    <Text color="$gray10">{i18n.t('loading_chart')}</Text>
                                </YStack>
                            )}
                        </YStack>

                        {/* Time Range Selector */}
                        <XStack justifyContent="space-around" backgroundColor="rgba(255,255,255,0.05)" borderRadius="$4" padding="$1">
                            {(['1D', '1W', '1M', '1Y', 'ALL'] as TimeRange[]).map((range) => (
                                <Button
                                    key={range}
                                    size="$2"
                                    chromeless={selectedRange !== range}
                                    backgroundColor={selectedRange === range ? '$gray5' : 'transparent'}
                                    onPress={() => setSelectedRange(range)}
                                    color={selectedRange === range ? 'white' : '$gray10'}
                                >
                                    {range}
                                </Button>
                            ))}
                        </XStack>

                        {/* Stats Grid */}
                        <YStack gap="$3" marginTop="$6" paddingBottom="$8">
                            <GlassCard key="holding" width="100%" padding="$4">
                                <YStack space="$2" alignItems="center">
                                    <Text color="$gray10" fontSize={14}>{i18n.t('your_holding')}</Text>
                                    <H3 color="white" fontSize={28}>{totalBalance.toFixed(6)} {symbol}</H3>
                                    <Text color="$gray11" fontSize={16}>
                                        ≈ {formatCurrency(totalValue, settings.currency)}
                                    </Text>
                                </YStack>
                            </GlassCard>
                        </YStack>

                    </YStack>
                </ScrollView>
            </SafeAreaView>
        </>
    );
}
