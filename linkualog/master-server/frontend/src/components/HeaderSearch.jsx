import { useEffect, useId, useRef, useState } from 'react';
import { searchVocabulary } from '../api/client';
import UiIcon from './UiIcon';
import './HeaderSearch.css';

export default function HeaderSearch({ onOpenVocabularyEntry }) {
  const input = useRef(null);
  const listId = useId();
  const [focused, setFocused] = useState(false);
  const [value, setValue] = useState('');
  const [response, setResponse] = useState(null);
  const [active, setActive] = useState(0);
  const query = value.trim();
  const expanded = focused && Boolean(query);
  const results = response?.results || [];

  useEffect(() => {
    const focusSearch = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return;
      const target = document.activeElement;
      if (target?.isContentEditable || target?.closest('input, textarea, select, [role="dialog"]')) return;
      if (document.querySelector('dialog[open], [aria-modal="true"], .vocab-editor-panel, .master-mobile-tools-panel')) return;
      event.preventDefault();
      input.current.focus();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await searchVocabulary(query, { includeAllCategories: true, limit: 6 });
        if (!cancelled) setResponse(data);
      } catch {
        if (!cancelled) setResponse({ error: true });
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [expanded, query]);

  const openEntry = ({ category, word, file }) => {
    input.current.blur();
    setValue('');
    onOpenVocabularyEntry({ category, word, fileKey: file });
  };

  const handleKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      input.current.blur();
    } else if (results.length && event.key === 'Enter') {
      event.preventDefault();
      openEntry(results[active]);
    } else if (results.length && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const next = (active + delta + results.length) % results.length;
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
    }
  };

  return (
    <div className="header-search" role="search">
      <UiIcon name="search" size={16} />
      <input
        ref={input}
        className="header-search-input"
        type="search"
        role="combobox"
        aria-label="搜索全部词条"
        placeholder="搜索词条或释义"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && results.length ? `${listId}-${active}` : undefined}
        aria-keyshortcuts="/"
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setResponse(null);
          setActive(0);
        }}
        onChange={(event) => {
          if (query !== event.target.value.trim()) {
            setResponse(null);
            setActive(0);
          }
          setValue(event.target.value);
        }}
        onKeyDown={handleKeyDown}
      />
      <kbd aria-hidden="true">/</kbd>
      {expanded && (
        <div className="header-search-dropdown" onMouseDown={(event) => event.preventDefault()}>
          {!results.length && (
            <div role="status">
              {!response ? '正在搜索…' : response.error ? '搜索失败，请稍后重试' : '没有找到匹配的词条'}
            </div>
          )}
          <div id={listId} role="listbox" aria-label="搜索结果">
            {results.map((entry, index) => (
              <div
                key={`${entry.category}/${entry.file}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={active === index}
                onMouseMove={() => setActive(index)}
                onClick={() => openEntry(entry)}
              >
                <strong>{entry.word}</strong>
                <span>{entry.category}</span>
                {entry.snippet && entry.snippet !== entry.word && <small>{entry.snippet}</small>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
