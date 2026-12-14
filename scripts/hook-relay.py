#!/usr/bin/python3
"""Local, one-way status relay. Never sends commands, file contents or transcripts."""
import html
import json
import os
from pathlib import Path
import re
import socket
import sys


def clean(value, limit=160, first_line=False):
    if not isinstance(value, str):
        return ''
    value = html.unescape(re.sub(r'<[^>]*>', '', value))
    if first_line:
        value = next((line.strip() for line in value.splitlines() if line.strip()), '')
    value = re.sub(r'[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]', ' ', value)
    return re.sub(r'\s+', ' ', value).strip()[:limit]


def category(name):
    text = name.lower()
    for pattern, label in [
        (r'ask|question|permission|user_input', 'ask'),
        (r'bash|command|terminal|stdin|test', 'command'),
        (r'patch|write|edit|replace|create_file', 'edit'),
        (r'search|find|browse|web', 'search'),
        (r'read|view|list|open|glob', 'read'),
        (r'agent|collaboration|task', 'agent'),
    ]:
        if re.search(pattern, text):
            return label
    return 'other'


def normalize(data, agent, strict):
    if not isinstance(data, dict):
        return None
    agy = agent == 'antigravity'
    hook = clean(data.get('hookEventName') if agy else data.get('hook_event_name'), 64)
    session = clean(data.get('conversationId') if agy else data.get('session_id'))
    if not hook or not session:
        return None
    event = {'hook': hook, 'sessionId': session, 'turnId': clean(data.get('turn_id'))}
    tool = data.get('toolCall') if agy else None
    tool = tool if isinstance(tool, dict) else {}
    name = clean(tool.get('name') if agy else data.get('tool_name'), 48)
    if agy:
        if hook == 'SessionStart':
            event.update(state='idle', eventKind='idle')
        elif hook in ('PreInvocation', 'PostInvocation'):
            number = data.get('invocationNum')
            event.update(state='working')
            if hook == 'PreInvocation' and number == 0:
                event['eventKind'] = 'turn_start'
            if isinstance(number, int) and number >= 0:
                event['invocationNum'] = number
        elif hook == 'PostToolUse':
            event.update(state='working', eventKind='tool_error' if data.get('error') else 'tool_end')
            event['toolCallId'] = clean(tool.get('id'))
        elif hook == 'Stop':
            reason = data.get('terminationReason')
            state = 'idle' if reason == 'USER_CANCELED' else 'error' if reason in (
                'ERROR', 'MAX_INVOCATIONS', 'MAX_FORCED_INVOCATIONS', 'MAX_TOKEN_BUDGET_EXCEEDED'
            ) else 'completed'
            event.update(state=state, eventKind=state)
            if data.get('fullyIdle') is False:
                event['fullyIdle'] = False
        else:
            return None
    else:
        event['hook_event_name'] = hook
        event['notification_type'] = clean(data.get('notification_type'), 64)
        event['toolCallId'] = clean(data.get('tool_use_id') or data.get('tool_call_id'))
    event['toolCategory'] = category(name)
    if not strict:
        workspace = data.get('cwd')
        paths = data.get('workspacePaths')
        if not workspace and isinstance(paths, list) and paths:
            workspace = paths[0]
        if isinstance(workspace, str):
            event['project'] = clean(os.path.basename(workspace.rstrip('/')), 48)
        event['titleHint'] = clean(data.get('lastUserInput') if agy else data.get('prompt'), 60, True)
        event['toolName'] = name
        event['model'] = clean(data.get('modelName') if agy else data.get('model'), 48)
        args = tool.get('args')
        if agy and isinstance(args, dict):
            # Only the explicit human-readable summary. Never any other tool argument.
            event['activity'] = clean(args.get('toolSummary'), 60, True)
    return {key: value for key, value in event.items() if value != ''}


def main(agent):
    if not re.fullmatch(r'[a-z0-9-]{1,32}', agent):
        return
    data = json.loads(sys.stdin.buffer.read(2 * 1024 * 1024))
    marker = Path(os.environ.get('TOKI_DATA_DIR', str(Path(__file__).resolve().parent))) / 'strict-privacy'
    payload = normalize(data, agent, marker.exists())
    if payload is None:
        return
    body = json.dumps(payload, separators=(',', ':')).encode()
    address = os.environ.get('TOKI_BRIDGE_SOCKET', '/tmp/toki-companion-%d/events.sock' % os.getuid())
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
        client.settimeout(0.08 if agent == 'antigravity' else 0.25)
        client.connect(address)
        header = ('POST /event/%s HTTP/1.1\r\nHost: localhost\r\n'
                  'Content-Type: application/json\r\nContent-Length: %d\r\n'
                  'Connection: close\r\n\r\n') % (agent, len(body))
        client.sendall(header.encode() + body)
        client.recv(256)


if __name__ == '__main__':
    agent = (sys.argv[1] if len(sys.argv) > 1 else 'codex').lower()
    try:
        main(agent)
    except Exception:
        pass
    finally:
        # Passive observation: never emit allow/deny, continue, or injected steps.
        if agent == 'antigravity':
            sys.stdout.write('{}\n')
