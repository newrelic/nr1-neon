import { useCallback, useMemo, useRef, useState } from 'react';

const hasFiles = (e) =>
  Array.from(e?.dataTransfer?.types || []).includes('Files');

// Makes an element a file drop target. Spread `dropHandlers` onto it; only file
// drags are intercepted (text/element drags behave normally). `isDragging` is
// true while a file is held over the element, for showing a drop overlay.
const useFileDrop = (onFile, { disabled = false } = {}) => {
  const [isDragging, setIsDragging] = useState(false);
  // dragenter/dragleave fire for every child crossed; count them so the overlay
  // doesn't flicker as the pointer moves over nested elements.
  const depth = useRef(0);

  const onDragEnter = useCallback(
    (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current += 1;
      if (!disabled) setIsDragging(true);
    },
    [disabled]
  );

  const onDragOver = useCallback(
    (e) => {
      if (!hasFiles(e)) return;
      // Without preventDefault the browser opens the dropped file itself.
      e.preventDefault();
      e.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
    },
    [disabled]
  );

  const onDragLeave = useCallback((e) => {
    if (!hasFiles(e)) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setIsDragging(false);
  }, []);

  const onDrop = useCallback(
    (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (!disabled && file) onFile?.(file);
    },
    [disabled, onFile]
  );

  const dropHandlers = useMemo(
    () => ({ onDragEnter, onDragOver, onDragLeave, onDrop }),
    [onDragEnter, onDragOver, onDragLeave, onDrop]
  );

  return { isDragging, dropHandlers };
};

export default useFileDrop;
