"""Tell the shop owner about a new order on Telegram. Best effort: it can never fail or delay an order."""
import json
import logging
import urllib.error
import urllib.request

from app.core.config import get_settings
from app.modules.orders.schemas import OrderOut
from app.modules.shipping.models import ShippingType

logger = logging.getLogger("uvicorn.error")
_MAX_CHARS = 4000  # Telegram refuses messages over 4096


def order_message(order: OrderOut) -> str:
    def dzd(amount: int) -> str:
        return f"{amount:,}".replace(",", " ") + " دج"

    delivery = "توصيل للمنزل" if order.shipping_type == ShippingType.home else "استلام من المكتب"
    lines = [
        f"🛒 طلب جديد {order.number}",
        f"المجموع: {dzd(order.total_amount)} (منها التوصيل {dzd(order.shipping_fee)})",
        "",
        f"الاسم: {order.customer_name}",
        f"الهاتف: {order.customer_phone}",
        f"العنوان: {order.wilaya_name}، {order.commune}",
        f"الشحن: {delivery}",
        "",
        *[f"• {item.title} × {item.quantity}" for item in order.items],
    ]
    if order.notes:
        lines += ["", f"ملاحظات: {order.notes}"]
    text = "\n".join(lines)
    return text if len(text) <= _MAX_CHARS else text[: _MAX_CHARS - 1] + "…"


def notify_new_order(order: OrderOut) -> None:
    """Runs after the response is sent. Never log the URL (it holds the bot token) or customer data."""
    settings = get_settings()
    if not settings.telegram_enabled:
        return
    # Plain text on purpose (no parse_mode): customer input can't inject formatting or links.
    body = json.dumps({"chat_id": settings.telegram_chat_id, "text": order_message(order)}).encode()
    request = urllib.request.Request(
        f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage",
        data=body,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=10):
            pass
    except urllib.error.HTTPError as exc:
        logger.error("Telegram alert for %s failed: HTTP %s", order.number, exc.code)
    except Exception as exc:  # noqa: BLE001 - the order is saved; an alert problem must stay an alert problem
        logger.error("Telegram alert for %s failed: %s", order.number, type(exc).__name__)
