
import React, {
  Children,
  isValidElement,
  useState
} from "react";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

// ========================================
// CLIPBOARD HELPER
// ========================================

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const textarea = document.createElement("textarea");

    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";

    document.body.appendChild(textarea);
    textarea.select();

    const successful = document.execCommand("copy");

    document.body.removeChild(textarea);

    if (!successful) {
      throw new Error("Clipboard copy failed.");
    }

    return true;
  } catch (error) {
    console.error("Clipboard error:", error);
    throw error;
  }
}

// ========================================
// CODE BLOCK
// ========================================

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await copyToClipboard(code);

      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Code copy failed:", error);
    }
  };

  return (
    <div className="code-block">
      <div className="code-header">
        <span>{language || "code"}</span>

        <button type="button" onClick={copyCode}>
          {copied ? "Copied!" : "Copy code"}
        </button>
      </div>

      <SyntaxHighlighter
        language={language || "text"}
        style={oneDark}
        PreTag="div"
        showLineNumbers
        wrapLongLines
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}

// ========================================
// MARKDOWN PREPROCESSOR
// ========================================

function MarkdownPre({ children }) {
  const child = Children.toArray(children)[0];

  if (isValidElement(child) && child.type === "code") {
    const className = child.props.className || "";
    const match = /language-([\w-]+)/.exec(className);

    return (
      <CodeBlock
        language={match?.[1] || ""}
        code={String(child.props.children || "").replace(/\n$/, "")}
      />
    );
  }

  return <pre>{children}</pre>;
}

// ========================================
// MAIN MESSAGE CONTENT
// ========================================

export default function MessageContent({
  content,
  role = "assistant",
  feedback = null,
  onFeedback,
  onRegenerate,
  showRegenerate = false,
  onEdit,
  showEdit = false,
  disabled = false
}) {
  const [copied, setCopied] = useState(false);
  const [shareStatus, setShareStatus] = useState("");

  // COPY COMPLETE MESSAGE
  const copyMessage = async () => {
    try {
      await copyToClipboard(content || "");

      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Message copy failed:", error);
    }
  };

  // SHARE MESSAGE
  const shareMessage = async () => {
    const text = content || "";

    try {
      if (navigator.share) {
        await navigator.share({
          title: "SIGMAgpt Response",
          text
        });

        setShareStatus("Shared successfully");
      } else {
        await copyToClipboard(text);
        setShareStatus("Copied to clipboard");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Share failed:", error);
        setShareStatus("Unable to share");
      }
    }

    setTimeout(() => setShareStatus(""), 2500);
  };

  return (
    <div className="message-content-wrapper">

      {/* MARKDOWN CONTENT */}

      <div className="markdown-content">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            pre: MarkdownPre,

            code({ children, className, ...props }) {
              return (
                <code
                  className={`inline-code ${className || ""}`}
                  {...props}
                >
                  {children}
                </code>
              );
            }
          }}
        >
          {content || ""}
        </ReactMarkdown>
      </div>

      {/* MESSAGE ACTIONS */}

      {content && (
        <div className="message-actions">

          {/* COPY */}

          <button
            type="button"
            className="message-action-btn"
            onClick={copyMessage}
            disabled={disabled}
            title="Copy response"
          >
            {copied ? "Copied!" : "Copy"}
          </button>

          {role === "assistant" && (
            <>

              {/* SHARE */}

              <button
                type="button"
                className="message-action-btn"
                onClick={shareMessage}
                disabled={disabled}
                title="Share response"
              >
                Share
              </button>

              {/* LIKE */}

              <button
                type="button"
                className={`message-action-btn ${
                  feedback === "like" ? "selected-feedback" : ""
                }`}
                onClick={() =>
                  onFeedback?.(
                    feedback === "like" ? null : "like"
                  )
                }
                disabled={disabled}
                title="Like response"
              >
                Like
              </button>

              {/* DISLIKE */}

              <button
                type="button"
                className={`message-action-btn ${
                  feedback === "dislike" ? "selected-feedback" : ""
                }`}
                onClick={() =>
                  onFeedback?.(
                    feedback === "dislike" ? null : "dislike"
                  )
                }
                disabled={disabled}
                title="Dislike response"
              >
                Dislike
              </button>

              {/* REGENERATE */}

              {showRegenerate && (
                <button
                  type="button"
                  className="message-action-btn"
                  onClick={onRegenerate}
                  disabled={disabled}
                  title="Regenerate response"
                >
                  Regenerate
                </button>
              )}

            </>
          )}

          {/* EDIT USER MESSAGE */}

          {role === "user" && showEdit && (
            <button
              type="button"
              className="message-action-btn"
              onClick={onEdit}
              disabled={disabled}
              title="Edit message"
            >
              Edit
            </button>
          )}

          {/* SHARE STATUS */}

          {shareStatus && (
            <span className="share-status">
              {shareStatus}
            </span>
          )}

        </div>
      )}

    </div>
  );
}
