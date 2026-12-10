import { useState } from 'react';
import { useT } from '../../lib/i18n';
import { sessionId } from '../../lib/session';
import { FoldRow, Key, Rows, copyText } from '../kit';

/** A value in mono with the key that copies it; the key reads "Copied" once the browser has copied. */
function CopyRow(props: { label: string; value: string; copyLabel: string }) {
  const { label, value, copyLabel } = props;
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="rec-copy">
      <span className="t-min">{label}</span>
      <code>{value}</code>
      <Key size="tool" onClick={async () => setCopied(await copyText(value))}>
        {copied ? t('Copied', 'कॉपी हो गया') : copyLabel}
      </Key>
    </div>
  );
}

/** The endpoint's row: read from the page's address only when the fold is open. */
function Endpoint() {
  const { t } = useT();
  return <CopyRow label={t('MCP endpoint', 'MCP एंडपॉइंट')} value={`${location.origin}/mcp`} copyLabel={t('Copy endpoint', 'एंडपॉइंट कॉपी करें')} />;
}

/**
 * What an agent needs to read this browser's checks over MCP, behind one closed row. The session id is the only thing
 * that opens the checks, so it is not in the page until the person asks for it, and the warning about it stays whole.
 */
export function AgentFold() {
  const { t } = useT();
  const [shown, setShown] = useState(false);
  return (
    <Rows className="rec-agent">
      <FoldRow summary={t('Let an agent read these checks', 'किसी एजेंट को ये जाँचें पढ़ने दें')}>
        <p className="rec-note">
          {t(
            'An agent connected to this server’s MCP endpoint can list these checks, read the site’s status against the drawings, draft issues and write the report. It needs this browser’s session id. Anyone who has the id can read these checks, so share it only with an agent you run.',
            'इस सर्वर के MCP एंडपॉइंट से जुड़ा एजेंट ये जाँचें देख सकता है, ड्रॉइंग के मुक़ाबले साइट की स्थिति पढ़ सकता है, इश्यू का मसौदा और रिपोर्ट बना सकता है। इसके लिए इस ब्राउज़र की सेशन आईडी चाहिए। जिसके पास यह आईडी है वह ये जाँचें पढ़ सकता है, इसलिए इसे सिर्फ़ अपने एजेंट को दें।',
          )}
        </p>
        <Endpoint />
        {shown ? (
          <CopyRow label={t('Session id', 'सेशन आईडी')} value={sessionId()} copyLabel={t('Copy session id', 'सेशन आईडी कॉपी करें')} />
        ) : (
          <Key size="tool" onClick={() => setShown(true)}>
            {t('Show this browser’s session id', 'इस ब्राउज़र की सेशन आईडी दिखाएँ')}
          </Key>
        )}
      </FoldRow>
    </Rows>
  );
}
