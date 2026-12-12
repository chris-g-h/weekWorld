import Modal from './Modal.jsx'

export default function ConfirmDialog({
  open,
  title = '确认删除',
  message,
  confirmText = '删除',
  onCancel,
  onConfirm,
  busy = false,
}) {
  return (
    <Modal
      open={open}
      title={title}
      width={400}
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
            取消
          </button>
          <button type="button" className="btn danger" onClick={onConfirm} disabled={busy}>
            {busy ? '处理中…' : confirmText}
          </button>
        </>
      }
    >
      <p className="confirm-text">{message}</p>
    </Modal>
  )
}