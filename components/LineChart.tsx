
import React, { useCallback, useMemo, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

interface ChartDataPoint {
    timestamp: number;
    value: number;
}

interface LineChartProps {
    data: ChartDataPoint[];
    width: number;
    height: number;
    color?: string;
    onPointSelected?: (point: ChartDataPoint | null) => void;
}

export const LineChart = ({ data, width, height, color = '#14F195', onPointSelected }: LineChartProps) => {
    const [cursorX, setCursorX] = useState<number | null>(null);

    // 1. Min/Max for Scaling
    const { min, max } = useMemo(() => {
        if (data.length === 0) return { min: 0, max: 0 };
        let min = data[0].value;
        let max = data[0].value;
        for (const d of data) {
            if (d.value < min) min = d.value;
            if (d.value > max) max = d.value;
        }
        return { min, max };
    }, [data]);

    // Padding to prevent line hitting exact edge
    const PADDING_TOP = 20;
    const PADDING_BOTTOM = 20;
    const CHART_HEIGHT = height - PADDING_TOP - PADDING_BOTTOM;

    // 2. Coordinate Mapping
    const getX = useCallback((index: number) => {
        if (data.length <= 1) return 0;
        return (index / (data.length - 1)) * width;
    }, [data.length, width]);

    const getY = useCallback((value: number) => {
        if (max === min) return height / 2;
        const normalized = (value - min) / (max - min);
        // Invert Y because SVG 0 is top
        return height - PADDING_BOTTOM - (normalized * CHART_HEIGHT);
    }, [CHART_HEIGHT, PADDING_BOTTOM, height, max, min]);

    // 3. Path Generation
    const pathD = useMemo(() => {
        if (data.length === 0) return '';

        let path = `M ${getX(0)} ${getY(data[0].value)}`;
        for (let i = 1; i < data.length; i++) {
            // Simple straight lines. Bezier is nicer but costlier to calc manually perfectly.
            // Let's stick to straight for accuracy of data points.
            path += ` L ${getX(i)} ${getY(data[i].value)}`;
        }
        return path;
    }, [data, getX, getY]);

    const fillPathD = useMemo(() => {
        if (data.length === 0) return '';
        return `${pathD} L ${width} ${height} L 0 ${height} Z`;
    }, [pathD, width, height, data.length]);

    // 4. Interaction Handling
    const handleTouch = useCallback((x: number) => {
        if (data.length === 0) return;

        // Clamp X
        const safeX = Math.max(0, Math.min(x, width));

        // Find adjacent data index
        const step = width / (data.length - 1);
        const index = Math.round(safeX / step);

        // Safety check
        if (index >= 0 && index < data.length) {
            const point = data[index];
            const pointX = getX(index);
            setCursorX(pointX);

            if (onPointSelected) {
                onPointSelected(point);
            }
            // Haptics.selectionAsync(); // Light haptic on scrub? Might be too much on every move.
        }
    }, [data, getX, onPointSelected, width]);

    const handleRelease = useCallback(() => {
        setCursorX(null);
        if (onPointSelected) {
            onPointSelected(null);
        }
    }, [onPointSelected]);

    const panResponder = useMemo(() => PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => handleTouch(evt.nativeEvent.locationX),
        onPanResponderMove: (evt) => handleTouch(evt.nativeEvent.locationX),
        onPanResponderRelease: () => handleRelease(),
        onPanResponderTerminate: () => handleRelease(),
    }), [handleRelease, handleTouch]);

    if (data.length === 0) return <View style={{ width, height }} />;

    return (
        <View style={{ width, height }} {...panResponder.panHandlers}>
            <Svg width={width} height={height}>
                <Defs>
                    <LinearGradient id="gradient" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor={color} stopOpacity="0.2" />
                        <Stop offset="1" stopColor={color} stopOpacity="0" />
                    </LinearGradient>
                </Defs>

                {/* Fill Gradient */}
                <Path d={fillPathD} fill="url(#gradient)" />

                {/* Main Line */}
                <Path d={pathD} stroke={color} strokeWidth={2} fill="none" />

                {/* Cursor Line & Dot */}
                {cursorX !== null && (
                    <>
                        <Line
                            x1={cursorX}
                            y1={0}
                            x2={cursorX}
                            y2={height}
                            stroke="rgba(255,255,255,0.2)"
                            strokeWidth={1}
                            strokeDasharray="4 4"
                        />
                        {/* We need to re-find the Y for the cursor X to draw dot correctly*/}
                        {(() => {
                            // Reverse calc index from X
                            const step = width / (data.length - 1);
                            const index = Math.round(cursorX / step);
                            if (index >= 0 && index < data.length) {
                                const cy = getY(data[index].value);
                                return (
                                    <Circle
                                        cx={cursorX}
                                        cy={cy}
                                        r={6}
                                        fill="white"
                                        stroke={color}
                                        strokeWidth={2}
                                    />
                                );
                            }
                            return null;
                        })()}
                    </>
                )}
            </Svg>
        </View>
    );
};
