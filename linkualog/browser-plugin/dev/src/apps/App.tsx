import { useEffect, useState } from 'react';
import Settings from '../components/Settings';
import VocabQueue from '../components/VocabQueue';
import UniversalVocabWidget from '../components/UniversalVocabWidget';
import ArticleTranslator from '../components/ArticleTranslator';
import UpdateNotice from '../components/UpdateNotice';
import { ArticleTranslationProvider } from '../components/ArticleTranslationContext';
import { isArticleTranslationEnabledForPage } from '../services/articleTranslator';
import { injectLinkualPageStyles } from './styles';
import type { YouTubeAdapter } from '../adapters/YouTubeAdapter';
import VideoPanel from '../components/VideoPanel';

export default function App({ adapter }: { adapter: YouTubeAdapter | null }) {
  const [settings, setSettings] = useState(false);
  const [translation, setTranslation] = useState(isArticleTranslationEnabledForPage);
  const [revision, setRevision] = useState(0);
  const [widget, setWidget] = useState(0);

  useEffect(() => {
    const refresh = () => setTranslation(isArticleTranslationEnabledForPage());
    const onSettings = () => {
      refresh();
      setRevision(v => v + 1);
    };
    const interval = adapter ? undefined : window.setInterval(refresh, 1200);
    window.addEventListener('linkual_settings_updated', onSettings);
    window.addEventListener('linkual_navigation', refresh);
    window.addEventListener('popstate', refresh);
    window.addEventListener('hashchange', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('linkual_settings_updated', onSettings);
      window.removeEventListener('linkual_navigation', refresh);
      window.removeEventListener('popstate', refresh);
      window.removeEventListener('hashchange', refresh);
    };
  }, [adapter]);

  useEffect(() => {
    if (!adapter && translation) injectLinkualPageStyles();
  }, [adapter, translation]);

  const openSettings = () => setSettings(true);
  return (
    <ArticleTranslationProvider enabled={translation && !adapter}>
      {adapter && <VideoPanel key={adapter.platformName} adapter={adapter} revision={revision}
        openSettings={openSettings} openWidget={() => setWidget(n => n + 1)} />}
      <UniversalVocabWidget onOpenSettings={openSettings} video={Boolean(adapter)} openRequest={widget} />
      <ArticleTranslator />
      <UpdateNotice />
      <VocabQueue />
      {settings && <Settings platform={adapter?.platformName || 'Universal'} onClose={() => setSettings(false)} />}
    </ArticleTranslationProvider>
  );
}
