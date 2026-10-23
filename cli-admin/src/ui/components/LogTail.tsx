import { Box, Text } from 'ink';

const DEFAULT_TAIL = 15;

export function LogTail({ lines, max = DEFAULT_TAIL }: { lines: string[]; max?: number }) {
  const tail = lines.slice(-max);
  return (
    <Box flexDirection="column" borderStyle="single" borderColor="gray" paddingX={1}>
      {tail.length === 0 ? (
        <Text dimColor>(en attente de sortie…)</Text>
      ) : (
        tail.map((line, idx) => (
          <Text key={`${lines.length - tail.length + idx}-${line}`}>{line}</Text>
        ))
      )}
    </Box>
  );
}
