/** MT-05V2.R16E · the collapsible frame of the Style Editor. Closed, it costs nothing: the Engine view is only built while the panel is open. */
import { useState, type ReactNode } from "react";

export function StyleEditorPanel({ defaultOpen, onOpenChange, children }: { readonly defaultOpen: boolean; readonly onOpenChange?: (open: boolean) => void; readonly children: () => ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return <details className="vse-panel" data-testid="style-editor-panel" open={open} onToggle={event => { setOpen(event.currentTarget.open); onOpenChange?.(event.currentTarget.open); }}>
    <summary><b>Style Editor</b> <small>quan sát pattern, nốt thực tế và con trỏ phát · thu gọn khi không dùng</small></summary>
    {open && children()}
  </details>;
}
