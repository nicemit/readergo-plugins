import { ChatPanel } from './ChatPanel';
import type { ChatUiPanelProps } from '@readergo/plugin-sdk';

/** Panel owned by readergo.chat.default. Mounted in the shell-right-dock slot. */
export function ChatUiPanel({
  onClose,
  variant = 'dock',
}: ChatUiPanelProps) {
  return (
    <ChatPanel
      variant={variant}
      onClose={onClose}
      onMinimize={onClose}
    />
  );
}
