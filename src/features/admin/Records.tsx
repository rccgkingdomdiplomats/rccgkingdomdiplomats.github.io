import { ResourcePage } from '@/components/Resource';
import { FollowUpButton } from '../portal/FollowUp';
import { useConfigs } from './configs';

export default function Records({ name }: { name: string }) {
  const configs = useConfigs();
  const config = configs[name as keyof typeof configs];
  return <ResourcePage config={name === 'visitors' ? { ...config, actions: (row) => <FollowUpButton visitor={row} /> } : config} />;
}
