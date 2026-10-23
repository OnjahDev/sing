import { Text } from 'ink';
import Spinner from 'ink-spinner';

export type StepStatus = 'pending' | 'running' | 'done' | 'failed';

export function StepLine({ label, status }: { label: string; status: StepStatus }) {
  if (status === 'running') {
    return (
      <Text>
        <Text color="cyan">
          <Spinner type="dots" />
        </Text>{' '}
        {label}
      </Text>
    );
  }
  if (status === 'done') {
    return (
      <Text>
        <Text color="green">✓</Text> {label}
      </Text>
    );
  }
  if (status === 'failed') {
    return (
      <Text>
        <Text color="red">✗</Text> <Text color="red">{label}</Text>
      </Text>
    );
  }
  return (
    <Text dimColor>
      · {label}
    </Text>
  );
}
