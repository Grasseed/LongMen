import { BlurView } from 'expo-blur';
import { StyleSheet } from 'react-native';
import { GetProps, Stack, styled } from 'tamagui';

// Tamagui styled component doesn't support the 'tint' prop of BlurView directly in the standard way
// so we wrap it.

export const GlassCardFrame = styled(Stack, {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    padding: 16,
});

export const GlassCard = (props: GetProps<typeof GlassCardFrame> & { intensity?: number }) => {
    return (
        <GlassCardFrame {...props}>
            <BlurView
                intensity={props.intensity ?? 20}
                tint="dark"
                style={StyleSheet.absoluteFill}
            />
            {/* Content sits on top of the blur view */}
            <Stack zIndex={1}>
                {props.children}
            </Stack>
        </GlassCardFrame>
    );
};
