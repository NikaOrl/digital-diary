import type { ComponentProps } from 'react';

import { Card } from './components';
import { styles } from './styles';

export function DashboardCard({
  style,
  ...props
}: ComponentProps<typeof Card>) {
  return <Card {...props} style={[styles.dashboardCard, style]} />;
}
