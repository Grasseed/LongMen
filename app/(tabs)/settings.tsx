import React from 'react';
import { ScrollView, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, H2, H4, Separator, Text, XStack, YStack } from 'tamagui';
import { AnimatedBackground } from '../../components/AnimatedBackground';
import { GlassCard } from '../../components/GlassCard';
import { IconSymbol } from '../../components/ui/icon-symbol';
import i18n from '../../i18n';
import { useStore } from '../../store';
import { Currency } from '../../types';

export default function SettingsScreen() {
    const { settings, setCurrency, setLanguage, togglePrivacyMode } = useStore();

    const currencies: Currency[] = ['USD', 'TWD', 'HKD', 'JPY'];
    const languages = [
        { code: 'en', label: 'English' },
        { code: 'zh-Hant', label: '繁體中文' },
    ];

    return (
        <>
            <AnimatedBackground />
            <SafeAreaView style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={{ padding: 20 }}>
                    <H2 color="white" marginBottom="$6" marginTop="$2">{i18n.t('settings')}</H2>

                    <YStack space="$6">

                        {/* General Settings */}
                        <GlassCard>
                            <YStack space="$4">
                                <H4 color="white">{i18n.t('general')}</H4>
                                <Separator borderColor="$gray8" />

                                <XStack justifyContent="space-between" alignItems="center">
                                    <XStack space="$3" alignItems="center">
                                        <IconSymbol name="eye.slash.fill" size={20} color="white" />
                                        <Text color="white" fontSize={16}>{i18n.t('privacy_mode')}</Text>
                                    </XStack>
                                    <Switch
                                        value={settings.isPrivacyMode}
                                        onValueChange={togglePrivacyMode}
                                        trackColor={{ false: '#333', true: '#14F195' }}
                                    />
                                </XStack>
                            </YStack>
                        </GlassCard>

                        {/* Currency */}
                        <GlassCard>
                            <YStack space="$4">
                                <H4 color="white">{i18n.t('currency')}</H4>
                                <Separator borderColor="$gray8" />

                                <XStack flexWrap="wrap" gap="$2">
                                    {currencies.map((c) => (
                                        <Button
                                            key={c}
                                            size="$3"
                                            backgroundColor={settings.currency === c ? '$purple10' : '$gray3'}
                                            onPress={() => setCurrency(c)}
                                        // chromeless={settings.currency !== c}
                                        >
                                            <Text color="white">{c}</Text>
                                        </Button>
                                    ))}
                                </XStack>
                            </YStack>
                        </GlassCard>

                        {/* Language */}
                        <GlassCard>
                            <YStack space="$4">
                                <H4 color="white">{i18n.t('language')}</H4>
                                <Separator borderColor="$gray8" />

                                <XStack flexWrap="wrap" gap="$2">
                                    {languages.map((l) => (
                                        <Button
                                            key={l.code}
                                            size="$3"
                                            backgroundColor={settings.language === l.code ? '$purple10' : '$gray3'}
                                            onPress={() => setLanguage(l.code as 'en' | 'zh-Hant')}
                                        >
                                            <Text color="white">{l.label}</Text>
                                        </Button>
                                    ))}
                                </XStack>
                            </YStack>
                        </GlassCard>

                        {/* About */}
                        <YStack alignItems="center" marginTop="$4">
                            <Text color="$gray11">{i18n.t('version_alpha')}</Text>
                            <Text color="$gray11" fontSize={12}>{i18n.t('powered_by')}</Text>
                        </YStack>

                    </YStack>
                </ScrollView>
            </SafeAreaView>
        </>
    );
}
