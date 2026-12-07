import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';

import { Button } from 'nr1';

const ANIMATION_CLASSES = {
  SLIDE_IN: 'slide-in',
  SLIDE_OUT: 'slide-out',
};

const Modal = ({ hidden, onClose, onHide, onShow, style, children }) => {
  const [animClass, setAnimClass] = useState('');
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!hidden) {
      dialog.showModal?.();
      // showModal() auto-focuses the first focusable element; defer a blur so the slide-in animation isn't interrupted.
      setTimeout(() => dialog.querySelector?.(':focus')?.blur?.());
      setAnimClass(ANIMATION_CLASSES.SLIDE_IN);
    } else if (dialog.open) {
      // Only animate out a dialog that's actually showing. On mount (hidden
      // from the start) the slide-out would never run, leaving the class stuck
      // so the first showModal() briefly played the slide-out before sliding in.
      setAnimClass(ANIMATION_CLASSES.SLIDE_OUT);
    }
  }, [hidden]);

  // A click on the <dialog> element itself (not the inner frame) means the user clicked the backdrop.
  const clickHandler = (e) => {
    if (e.target === dialogRef.current) onClose?.();
  };

  const animationEndHandler = () => {
    if (animClass === ANIMATION_CLASSES.SLIDE_IN) {
      onShow?.();
    } else if (animClass === ANIMATION_CLASSES.SLIDE_OUT) {
      // Close is deferred to animationEnd so the slide-out animation plays before the dialog is removed from the a11y tree.
      onHide?.();
      dialogRef.current?.close?.();
    }
    setAnimClass('');
  };

  return (
    <dialog ref={dialogRef} className="modal-dialog" onClick={clickHandler}>
      <div
        className={`modal-frame ${animClass}`}
        style={style}
        onAnimationEnd={animationEndHandler}
      >
        <Button
          ariaLabel="Close modal"
          className="close-button"
          iconType={Button.ICON_TYPE.INTERFACE__SIGN__CLOSE}
          sizeType={Button.SIZE_TYPE.SMALL}
          variant={Button.VARIANT.TERTIARY}
          autoFocus={false}
          onClick={onClose}
        />
        <div className="modal-dialog-content">{children}</div>
      </div>
    </dialog>
  );
};

Modal.propTypes = {
  hidden: PropTypes.bool,
  style: PropTypes.object,
  onClose: PropTypes.func,
  onHide: PropTypes.func,
  onShow: PropTypes.func,
  children: PropTypes.oneOfType([
    PropTypes.arrayOf(PropTypes.node),
    PropTypes.node,
  ]),
};

export default Modal;
