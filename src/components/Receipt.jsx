import { paymentLabel, formatDateBy, formatTimeBy } from '../api';

export const FORMAT_CONFIG = {
  '58mm': { width: '58mm', pad: '1.5mm', fontSize: '9px', titleSize: '13px', totalSize: '12px', logoH: '12mm' },
  '80mm': { width: '80mm', pad: '2.5mm', fontSize: '11px', titleSize: '16px', totalSize: '15px', logoH: '16mm' },
  a4: { width: '180mm', pad: '6mm', fontSize: '13px', titleSize: '22px', totalSize: '20px', logoH: '24mm' },
};

function normalizeFormat(format) {
  const f = String(format || '80mm').toLowerCase();
  return FORMAT_CONFIG[f] ? f : '80mm';
}

function parseLegacyContact(cafeContact) {
  if (!cafeContact) return { phone: '', address: '' };
  const lines = String(cafeContact)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let phone = '';
  const rest = [];
  for (const line of lines) {
    if (/^phone\s*:/i.test(line) && !phone) phone = line.replace(/^phone\s*:\s*/i, '').trim();
    else rest.push(line);
  }
  return { phone, address: rest.join('\n') };
}

export default function Receipt({ order, settings = {}, format = '80mm', preview = true }) {
  const fmt = normalizeFormat(format);
  const cfg = FORMAT_CONFIG[fmt] || FORMAT_CONFIG['80mm'];
  const isA4 = fmt === 'a4';
  const line = {
    borderTop: '1px dashed #000',
    margin: isA4 ? '10px 0' : '5px 0',
  };

  const cafeName = settings.cafeName || 'Cafe & Bakery';
  const symbol = String(settings.currencySymbol || 'Rs.');
  const symbolSpace = /[A-Za-z.]$/.test(symbol) ? ' ' : '';

  function moneyPlain(n) {
    const num = Number(n || 0);
    const safe = Number.isFinite(num) ? num : 0;
    return `${symbol}${symbolSpace}${safe.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
  }

  const discount = Number(order?.discount || 0);
  const tax = Number(order?.tax || 0);
  const refund = Number(order?.refundAmount || 0);
  const netPaid = Math.max(0, Number(order?.total || 0) - refund);
  const items = order?.items || [];
  const orderCode = order?.orderId || `#${String(order?._id || '').slice(-6).toUpperCase()}`;
  const isCancelled = order?.status === 'cancelled';
  const isFullyRefunded = !isCancelled && refund > 0 && netPaid <= 0;

  const legacy = settings.phone || settings.address ? { phone: '', address: '' } : parseLegacyContact(settings.cafeContact);
  const phone = settings.phone || legacy.phone || '';
  const address = settings.address || legacy.address || '';
  const showLogo = settings.showLogo !== false && Boolean(settings.cafeLogo);
  const showPhone = settings.showPhone !== false && Boolean(phone);
  const showAddress = settings.showAddress !== false && Boolean(address);
  const footer =
    settings.receiptFooter !== undefined && settings.receiptFooter !== null
      ? String(settings.receiptFooter)
      : 'Thank you for your visit!';

  const dateSource = order?.createdAt || new Date();
  const dateStr = formatDateBy(dateSource, settings.dateFormat || 'DD/MM/YYYY');
  const timeStr = formatTimeBy(dateSource, settings.timeFormat || '12h');

  return (
    <div
      className={preview ? 'bg-white shadow-md border border-stone-200 rounded-lg' : ''}
      style={{
        width: cfg.width,
        maxWidth: '100%',
        boxSizing: 'border-box',
        padding: cfg.pad,
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: cfg.fontSize,
        lineHeight: isA4 ? 1.5 : 1.35,
        color: '#000',
        backgroundColor: '#fff',
        margin: '0 auto',
        overflowWrap: 'anywhere',
        wordBreak: 'break-word',
      }}
    >
      <div style={{ textAlign: 'center' }}>
        {showLogo ? (
          <img
            src={settings.cafeLogo}
            alt={cafeName}
            style={{
              display: 'block',
              margin: `0 auto ${isA4 ? '8px' : '4px'}`,
              maxHeight: cfg.logoH,
              maxWidth: '75%',
              objectFit: 'contain',
            }}
          />
        ) : null}
        <div style={{ fontWeight: 700, fontSize: cfg.titleSize, letterSpacing: '0.5px' }}>{cafeName}</div>
        {settings.businessInfo ? (
          <div style={{ marginTop: '2px' }}>{settings.businessInfo}</div>
        ) : null}
        {showPhone ? (
          <div style={{ marginTop: '2px' }}>Phone: {phone}</div>
        ) : null}
        {showAddress ? (
          <div style={{ whiteSpace: 'pre-line', marginTop: '2px' }}>{address}</div>
        ) : null}
      </div>

      <div style={line} />

      {isCancelled ? (
        <div
          data-testid="cancelled-banner"
          style={{
            border: '2px solid #000',
            backgroundColor: '#f0f0f0',
            padding: isA4 ? '8px 6px' : '5px 4px',
            textAlign: 'center',
            fontWeight: 800,
            fontSize: isA4 ? '18px' : '13px',
            letterSpacing: '1px',
            marginBottom: isA4 ? '10px' : '6px',
          }}
        >
          CANCELLED — ORDER CANCELLED
        </div>
      ) : null}
      {isFullyRefunded ? (
        <div
          style={{
            border: '2px solid #000',
            backgroundColor: '#f0f0f0',
            padding: isA4 ? '8px 6px' : '5px 4px',
            textAlign: 'center',
            fontWeight: 800,
            fontSize: isA4 ? '18px' : '13px',
            letterSpacing: '1px',
            marginBottom: isA4 ? '10px' : '6px',
          }}
        >
          REFUNDED — PAYMENT RETURNED
        </div>
      ) : null}

      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, gap: '6px' }}>
        <span style={{ flexShrink: 0 }}>Order:</span>
        <span>{orderCode}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
        <span>Date:</span>
        <span>
          {dateStr} {timeStr}
        </span>
      </div>
      {isCancelled && order?.cancelledAt ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
          <span>Cancelled:</span>
          <span>
            {formatDateBy(order.cancelledAt, settings.dateFormat || 'DD/MM/YYYY')}{' '}
            {formatTimeBy(order.cancelledAt, settings.timeFormat || '12h')}
          </span>
        </div>
      ) : null}
      {order?.customerName ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
          <span style={{ flexShrink: 0 }}>Customer:</span>
          <span style={{ textAlign: 'right' }}>{order.customerName}</span>
        </div>
      ) : null}
      {order?.customerPhone ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
          <span style={{ flexShrink: 0 }}>Cust. Phone:</span>
          <span style={{ textAlign: 'right' }}>{order.customerPhone}</span>
        </div>
      ) : null}

      <div style={line} />

      <div>
        {items.map((it, idx) => (
          <div key={idx} style={{ marginBottom: isA4 ? '10px' : '6px' }}>
            <div style={{ fontWeight: 700 }}>{it.name}</div>
            {(it.variant || it.flavor) && (
              <div>
                {[it.variant ? `Size: ${it.variant}` : '', it.flavor ? `Flavor: ${it.flavor}` : '']
                  .filter(Boolean)
                  .join(' | ')}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
              <span>
                {it.qty} x {moneyPlain(it.price)}
              </span>
              <span style={{ fontWeight: 600 }}>{moneyPlain(it.price * it.qty)}</span>
            </div>
          </div>
        ))}
      </div>

      <div style={line} />

      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>Subtotal</span>
        <span>{moneyPlain(order?.subtotal)}</span>
      </div>
      {discount > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Discount</span>
          <span>-{moneyPlain(discount)}</span>
        </div>
      )}
      {tax > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Tax</span>
          <span>{moneyPlain(tax)}</span>
        </div>
      )}

      <div
        style={{
          borderTop: '2px solid #000',
          borderBottom: '2px solid #000',
          padding: isA4 ? '8px 0' : '4px 0',
          margin: isA4 ? '10px 0' : '5px 0',
          display: 'flex',
          justifyContent: 'space-between',
          fontWeight: 700,
          fontSize: cfg.totalSize,
        }}
      >
        <span>Total</span>
        <span>{moneyPlain(order?.total)}</span>
      </div>

      {refund > 0 ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Returned / Refund</span>
            <span>-{moneyPlain(refund)}</span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontWeight: 700,
              borderTop: '1px dashed #000',
              paddingTop: isA4 ? '6px' : '3px',
              marginTop: isA4 ? '6px' : '3px',
            }}
          >
            <span>Net Paid</span>
            <span>{moneyPlain(netPaid)}</span>
          </div>
        </>
      ) : null}

      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
        <span>{isCancelled ? 'Original Payment:' : 'Payment:'}</span>
        <span>{paymentLabel(order?.paymentMethod)}</span>
      </div>
      {refund > 0 && order?.refundedAt ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
          <span>Refunded:</span>
          <span>
            {formatDateBy(order.refundedAt, settings.dateFormat || 'DD/MM/YYYY')}{' '}
            {formatTimeBy(order.refundedAt, settings.timeFormat || '12h')}
          </span>
        </div>
      ) : null}
      {!isCancelled && order?.refundReason ? (
        <div style={{ marginTop: '4px', fontSize: isA4 ? '11px' : '9px' }}>
          Return reason: {order.refundReason}
        </div>
      ) : null}
      {isCancelled && order?.cancellationReason ? (
        <div style={{ marginTop: '4px', fontSize: isA4 ? '11px' : '9px' }}>
          Reason: {order.cancellationReason}
        </div>
      ) : null}

      {footer ? (
        <>
          <div style={line} />
          <div style={{ textAlign: 'center', whiteSpace: 'pre-line' }}>{footer}</div>
        </>
      ) : null}
    </div>
  );
}
