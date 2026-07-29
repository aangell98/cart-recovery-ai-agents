import sys
import unittest
import base64
import hashlib
import hmac
import os
import time
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))

from ai_provider import _bedrock_messages  # noqa: E402
import wa_sessions  # noqa: E402
import whatsapp  # noqa: E402
import telegram  # noqa: E402
from main import _require_messaging_gateway  # noqa: E402


class BedrockMessageTests(unittest.TestCase):
    def test_normalizes_assistant_first_history_and_retains_kickoff(self):
        system, turns = _bedrock_messages([
            {"role": "system", "content": "system rules"},
            {"role": "assistant", "content": "previous agent reply"},
            {"role": "assistant", "content": "another reply"},
            {"role": "user", "content": "start the recovery conversation"},
        ])

        self.assertEqual(system, [{"text": "system rules"}])
        self.assertEqual([turn["role"] for turn in turns], ["user", "assistant", "user"])
        self.assertIn("Contexto previo", turns[0]["content"][0]["text"])
        self.assertIn("another reply", turns[1]["content"][0]["text"])
        self.assertEqual(turns[-1]["content"][0]["text"], "start the recovery conversation")

    def test_merges_repeated_user_history(self):
        _, turns = _bedrock_messages([
            {"role": "user", "content": "first"},
            {"role": "user", "content": "kickoff"},
        ])
        self.assertEqual(len(turns), 1)
        self.assertEqual(turns[0]["role"], "user")
        self.assertIn("kickoff", turns[0]["content"][0]["text"])


class MessagingSessionTests(unittest.TestCase):
    def test_phone_cannot_authorize_dashboard_history(self):
        session = wa_sessions.start_session("+34600123456", {}, {})
        self.assertIsNone(wa_sessions.get_authorized_session(session.phone, session.subscription_ticket))
        self.assertIs(wa_sessions.get_authorized_session(session.session_id, session.subscription_ticket), session)
        self.assertIsNone(wa_sessions.get_authorized_session(session.session_id, "wrong-ticket"))

    def test_ticket_is_single_use(self):
        session = wa_sessions.start_session("+34600123457", {}, {})
        self.assertIs(wa_sessions.get_authorized_session(session.session_id, session.subscription_ticket), session)
        self.assertIsNone(wa_sessions.get_authorized_session(session.session_id, session.subscription_ticket))

    def test_expired_session_is_cleaned_up(self):
        session = wa_sessions.start_session("+34600123458", {}, {})
        session.expires_at = time.monotonic() - 1
        self.assertIsNone(wa_sessions.get_authorized_session(session.session_id, session.subscription_ticket))

    def test_ticket_rotation_allows_one_authenticated_reconnect(self):
        session = wa_sessions.start_session("+34600123459", {}, {})
        first = session.subscription_ticket
        self.assertIs(wa_sessions.get_authorized_session(session.session_id, first), session)
        rotated = wa_sessions.issue_subscription_ticket(session)
        self.assertNotEqual(first, rotated)
        self.assertIs(wa_sessions.get_authorized_session(session.session_id, rotated), session)

    def test_expiry_does_not_remove_newer_phone_mapping(self):
        old = wa_sessions.start_session("+34600123460", {}, {})
        current = wa_sessions.start_session("+34600123460", {}, {})
        old.expires_at = time.monotonic() - 1
        wa_sessions.cleanup_expired()
        self.assertIs(wa_sessions.get_session("+34600123460"), current)

    def test_expiry_preserves_active_telegram_chat_owner(self):
        old = wa_sessions.start_session("old-code", {}, {}, channel="telegram", chat_id="chat-1")
        current = wa_sessions.start_session("new-code", {}, {}, channel="telegram", chat_id="chat-1")
        wa_sessions.LAST_TG_CHAT = "chat-1"
        wa_sessions.TG_CHAT_TO_KEY["chat-1"] = current.phone
        old.expires_at = time.monotonic() - 1
        wa_sessions.cleanup_expired()
        self.assertEqual(wa_sessions.LAST_TG_CHAT, "chat-1")
        self.assertEqual(wa_sessions.TG_CHAT_TO_KEY["chat-1"], current.phone)


class GatewayAndWebhookTests(unittest.TestCase):
    def setUp(self):
        self.original = os.environ.copy()

    def tearDown(self):
        os.environ.clear()
        os.environ.update(self.original)

    def test_billable_gateway_rejects_missing_token(self):
        os.environ["PUBLIC_MESSAGING_GATEWAY_TOKEN"] = "gateway-token"
        request = SimpleNamespace(headers={}, client=SimpleNamespace(host="127.0.0.1"))
        with self.assertRaises(Exception):
            _require_messaging_gateway(request)

    def test_twilio_signature_and_simulation_only_generic_payload(self):
        os.environ["WHATSAPP_PROVIDER"] = "twilio"
        os.environ["TWILIO_AUTH_TOKEN"] = "twilio-secret"
        form = {"Body": "hola", "From": "whatsapp:+34600123456"}
        url = "https://example.test/api/whatsapp/webhook"
        signed = url + "".join(f"{key}{form[key]}" for key in sorted(form))
        signature = base64.b64encode(hmac.new(b"twilio-secret", signed.encode(), hashlib.sha1).digest()).decode()
        self.assertTrue(whatsapp.verify_webhook({"X-Twilio-Signature": signature}, b"", form, url))
        self.assertEqual(whatsapp.parse_inbound("", b"", None, {"from": "+34", "text": "unsafe"}), [])
        os.environ["WHATSAPP_PROVIDER"] = "sim"
        self.assertEqual(len(whatsapp.parse_inbound("", b"", None, {"from": "+34", "text": "safe"})), 1)

    def test_telegram_webhook_secret(self):
        os.environ["TELEGRAM_WEBHOOK_SECRET"] = "telegram-secret"
        self.assertTrue(telegram.verify_webhook({"X-Telegram-Bot-Api-Secret-Token": "telegram-secret"}))
        self.assertFalse(telegram.verify_webhook({"X-Telegram-Bot-Api-Secret-Token": "wrong"}))

    def test_acs_requires_configured_secret(self):
        os.environ["WHATSAPP_PROVIDER"] = "acs"
        os.environ["ACS_WEBHOOK_SECRET"] = "acs-secret"
        self.assertTrue(whatsapp.verify_webhook({"X-Recovery-ACS-Webhook-Token": "acs-secret"}, b"", None, ""))
        self.assertFalse(whatsapp.verify_webhook({"Aeg-Event-Type": "Notification"}, b"", None, ""))


if __name__ == "__main__":
    unittest.main()
