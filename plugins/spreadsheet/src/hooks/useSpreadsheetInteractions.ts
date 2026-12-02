import { useState, useEffect, useCallback, useRef } from 'react';
import type { SpreadsheetActions } from '../core/SpreadsheetEngine';

type SpreadsheetEngineRef = { actions: SpreadsheetActions };

export function useSpreadsheetInteractions(engine: SpreadsheetEngineRef) {
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    row: number;
    col: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const handleFocus = useCallback(
    (row: number, col: number) => {
      engine.actions.setActiveCell(row, col);
    },
    [engine],
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, row: number, col: number) => {
      e.preventDefault();
      e.stopPropagation();
      engine.actions.setActiveCell(row, col);
      setContextMenu({ x: e.clientX, y: e.clientY, row, col });
    },
    [engine],
  );

  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const dispatchMenuAction = useCallback(
    (action: string) => {
      switch (action) {
        case 'add-row-above':
          engine.actions.addRowAbove();
          break;
        case 'add-row-below':
          engine.actions.addRowBelow();
          break;
        case 'delete-row':
          engine.actions.deleteRow();
          break;
        case 'add-col-left':
          engine.actions.addColumnLeft();
          break;
        case 'add-col-right':
          engine.actions.addColumnRight();
          break;
        case 'delete-col':
          engine.actions.deleteColumn();
          break;
        case 'clear-cell':
          engine.actions.clearCell();
          break;
        default:
          break;
      }
      setContextMenu(null);
    },
    [engine],
  );

  // Close when pointer is outside the menu. Ignore the opening gesture.
  useEffect(() => {
    if (!contextMenu) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      setContextMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };

    const timer = window.setTimeout(() => {
      document.addEventListener('pointerdown', onPointerDown, true);
      document.addEventListener('keydown', onKey);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  return {
    contextMenu,
    menuRef,
    setContextMenu,
    closeContextMenu,
    handleFocus,
    handleContextMenu,
    dispatchMenuAction,
  };
}
