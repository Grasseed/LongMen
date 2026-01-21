import React, { useMemo } from 'react';
import Svg, { G, Path } from 'react-native-svg';

interface DonutChartProps {
    size: number;
    strokeWidth: number;
    data: { value: number; color: string }[];
}

export const DonutChart = ({ size, strokeWidth, data }: DonutChartProps) => {
    const radius = (size - strokeWidth) / 2;
    const center = size / 2;
    const total = data.reduce((acc, item) => acc + item.value, 0);

    const slices = useMemo(() => {
        let currentAngle = 0;
        return data.map((item) => {
            const percentage = item.value / total;
            const angle = percentage * 360;

            const startAngle = currentAngle;
            const endAngle = currentAngle + angle;
            currentAngle += angle;

            return {
                color: item.color,
                startAngle,
                endAngle,
                largeArcFlag: angle > 180 ? 1 : 0
            };
        });
    }, [data, total]);

    // Function to calculate path for an arc
    const createArc = (startAngle: number, endAngle: number) => {
        const startRad = (startAngle - 90) * Math.PI / 180.0;
        const endRad = (endAngle - 90) * Math.PI / 180.0;

        const x1 = center + radius * Math.cos(startRad);
        const y1 = center + radius * Math.sin(startRad);
        const x2 = center + radius * Math.cos(endRad);
        const y2 = center + radius * Math.sin(endRad);

        // If it's a full circle (or very close), handle it specifically
        if (Math.abs(endAngle - startAngle) >= 360) {
            return `M ${center}, ${center - radius} A ${radius},${radius} 0 1,1 ${center},${center + radius} A ${radius},${radius} 0 1,1 ${center},${center - radius}`;
        }

        return `M ${x1} ${y1} A ${radius} ${radius} 0 ${endAngle - startAngle > 180 ? 1 : 0} 1 ${x2} ${y2}`;
    };

    return (
        <Svg width={size} height={size}>
            <G>
                {slices.map((slice, index) => (
                    <Path
                        key={index}
                        d={createArc(slice.startAngle, slice.endAngle)}
                        stroke={slice.color}
                        strokeWidth={strokeWidth}
                        fill="none"
                        strokeLinecap="round" // Optional: makes segment ends round
                    />
                ))}
            </G>
        </Svg>
    );
};
