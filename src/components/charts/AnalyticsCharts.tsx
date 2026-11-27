import React from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { useTheme } from '../../context/ThemeContext';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface SeriesChartProps {
  labels: string[];
  values: number[];
  datasetLabel: string;
  secondaryValues?: number[];
  secondaryLabel?: string;
}

export function BarMetricChart({
  labels,
  values,
  datasetLabel,
  secondaryValues,
  secondaryLabel,
}: SeriesChartProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const gridColor = isDark ? 'rgba(161, 166, 159, 0.14)' : 'rgba(28, 30, 28, 0.08)';
  const tickColor = isDark ? '#A1A69F' : '#5C615C';

  const datasets = [
    {
      label: datasetLabel,
      data: values,
      backgroundColor: isDark ? '#3E8B6B' : '#1F4A38',
      borderRadius: 6,
      maxBarThickness: 36,
    },
  ];

  if (secondaryValues && secondaryLabel) {
    datasets.push({
      label: secondaryLabel,
      data: secondaryValues,
      backgroundColor: isDark ? '#DF7B57' : '#C86442',
      borderRadius: 6,
      maxBarThickness: 36,
    });
  }

  return (
    <div className="w-full h-64">
      <Bar
        data={{ labels, datasets }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: Boolean(secondaryValues),
              labels: { color: tickColor, font: { size: 12 } },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: tickColor, font: { size: 11 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: tickColor, precision: 0, font: { size: 11 } },
            },
          },
        }}
      />
    </div>
  );
}

export function LineTrendChart({ labels, values, datasetLabel }: SeriesChartProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const gridColor = isDark ? 'rgba(161, 166, 159, 0.14)' : 'rgba(28, 30, 28, 0.08)';
  const tickColor = isDark ? '#A1A69F' : '#5C615C';
  const lineColor = isDark ? '#3E8B6B' : '#1F4A38';

  return (
    <div className="w-full h-64">
      <Line
        data={{
          labels,
          datasets: [
            {
              label: datasetLabel,
              data: values,
              borderColor: lineColor,
              backgroundColor: isDark ? 'rgba(62, 139, 107, 0.16)' : 'rgba(31, 74, 56, 0.10)',
              fill: true,
              tension: 0.35,
              pointRadius: 4,
              pointBackgroundColor: '#C86442',
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: { color: tickColor, font: { size: 12 } },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: tickColor, font: { size: 11 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: tickColor, precision: 0, font: { size: 11 } },
            },
          },
        }}
      />
    </div>
  );
}

export function DoughnutDistributionChart({
  labels,
  values,
}: {
  labels: string[];
  values: number[];
}) {
  const { theme } = useTheme();
  const tickColor = theme === 'dark' ? '#D4D7D2' : '#3C403C';

  return (
    <div className="w-full h-64 flex items-center justify-center">
      <Doughnut
        data={{
          labels,
          datasets: [
            {
              data: values,
              backgroundColor: ['#1F4A38', '#6E8F7B', '#C86442', '#7D6FB3', '#B48A5A', '#496E5D'],
              borderWidth: 0,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: { color: tickColor, padding: 14, font: { size: 11 } },
            },
          },
        }}
      />
    </div>
  );
}
