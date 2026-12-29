import { useEffect, useRef } from "react";

export default function ConfirmModal({ message, onConfirm, onCancel }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="cm-modal"
      onCancel={onCancel}
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div className="cm-body">
        <h3>تأكيد المسح</h3>
        <p>{message}</p>
        <div className="cm-actions">
          <button type="button" className="cm-cancel" autoFocus onClick={onCancel}>
            إلغاء
          </button>
          <button type="button" className="cm-delete" onClick={onConfirm}>
            مسح
          </button>
        </div>
      </div>
    </dialog>
  );
}