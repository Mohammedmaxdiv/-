import { useEffect, useState } from 'react';
import {
  Check,
  FolderGit2,
  GitBranch,
  Github,
  Globe,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Terminal,
} from 'lucide-react';
import { useAppStore } from '@/src/stores/useAppStore';
import { githubIntegration, type GitHubRepoItem, type GitHubFileEntry } from '@/src/services/githubIntegration';
import { notificationManager } from '@/src/notifications/NotificationManager';
import { t } from '@/src/utils/i18n';

export function GithubPage() {
  const lang = useAppStore((s) => s.settings.language);
  const [tokenInput, setTokenInput] = useState(githubIntegration.getToken() || '');
  const [isConnected, setIsConnected] = useState(Boolean(githubIntegration.getToken()));
  const [username, setUsername] = useState<string | null>(null);
  const [repos, setRepos] = useState<GitHubRepoItem[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<string>(githubIntegration.getCurrentRepo() || '');
  const [repoTree, setRepoTree] = useState<GitHubFileEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Commit form
  const [commitPath, setCommitPath] = useState('src/app.ts');
  const [commitContent, setCommitContent] = useState('// AetherNet AI sync code\nconsole.log("Synced");');
  const [commitMsg, setCommitMsg] = useState('feat(sync): update via AetherNet AI');

  const checkConnection = async (tokenVal?: string) => {
    setLoading(true);
    const res = await githubIntegration.testConnection(tokenVal);
    setLoading(false);
    if (res.ok) {
      setIsConnected(true);
      setUsername(res.username ?? 'Connected User');
      if (tokenVal !== undefined) githubIntegration.setToken(tokenVal);
      notificationManager.notify({
        level: 'success',
        title: lang === 'ar' ? 'تم الاتصال بحساب GitHub بنجاح' : 'Connected to GitHub successfully',
      });
      void loadRepos();
    } else {
      setIsConnected(false);
      setUsername(null);
      notificationManager.notify({
        level: 'error',
        title: res.message || (lang === 'ar' ? 'فشل التحقق من رمز GitHub' : 'GitHub token verification failed'),
      });
    }
  };

  const loadRepos = async () => {
    const list = await githubIntegration.listUserRepos();
    setRepos(list);
    if (list.length > 0 && !selectedRepo) {
      setSelectedRepo(list[0].fullName);
      githubIntegration.setCurrentRepo(list[0].fullName);
    }
  };

  const loadTree = async (repoName: string) => {
    if (!repoName) return;
    setLoading(true);
    const tree = await githubIntegration.getRepoTree(repoName);
    setRepoTree(tree);
    setLoading(false);
  };

  useEffect(() => {
    if (isConnected) {
      void loadRepos();
      if (selectedRepo) {
        void loadTree(selectedRepo);
      }
    }
  }, [isConnected]);

  const handleSelectRepo = (fullName: string) => {
    setSelectedRepo(fullName);
    githubIntegration.setCurrentRepo(fullName);
    void loadTree(fullName);
  };

  const handleCommit = async () => {
    if (!selectedRepo || !commitPath.trim() || !commitContent.trim()) return;
    setLoading(true);
    const res = await githubIntegration.commitFile({
      repoFullName: selectedRepo,
      path: commitPath.trim(),
      content: commitContent,
      message: commitMsg.trim() || 'Update via AetherNet AI',
    });
    setLoading(false);
    if (res.ok) {
      notificationManager.notify({
        level: 'success',
        title: lang === 'ar' ? 'تم الالتزام والدفع (Commit) بنجاح' : 'Committed successfully to GitHub',
      });
      void loadTree(selectedRepo);
    } else {
      notificationManager.notify({
        level: 'error',
        title: res.error || (lang === 'ar' ? 'فشل رفع الالتزام' : 'Commit failed'),
      });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'ربط وتكامل GitHub' : 'GitHub Integration'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {lang === 'ar'
                ? 'استعراض المستودعات، سحب الملفات، والالتزام (Commit) مباشرة مع مستودعات GitHub الخاصة بك.'
                : 'Browse repositories, pull files, and commit changes directly to your GitHub repositories.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                isConnected
                  ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${isConnected ? 'bg-teal-600 animate-pulse' : 'bg-slate-400'}`} />
              {isConnected ? (username ? `@${username}` : (lang === 'ar' ? 'متصل' : 'Connected')) : (lang === 'ar' ? 'غير متصل' : 'Disconnected')}
            </span>
          </div>
        </div>

        {/* Token Configuration Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'ar' ? 'رمز المصادقة الشخصي (Personal Access Token)' : 'Personal Access Token (PAT)'}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'أنشئ رمز وصول شخصي (Classic PAT مع صلاحيات repo) من إعدادات حساب GitHub الخاص بك.'
              : 'Generate a Personal Access Token with repo scopes in your GitHub Developer Settings.'}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              onClick={() => void checkConnection(tokenInput)}
              disabled={loading || !tokenInput.trim()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Github className="h-4 w-4" />
              <span>{lang === 'ar' ? 'ربط الحساب' : 'Connect Account'}</span>
            </button>
          </div>
        </section>

        {/* Repositories & File Sync Section */}
        {isConnected && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'ar' ? 'اختر المستودع (Repository)' : 'Select Repository'}
                </h2>
                <button
                  type="button"
                  onClick={() => void loadRepos()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{lang === 'ar' ? 'تحديث القائمة' : 'Refresh Repos'}</span>
                </button>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {repos.map((repo) => {
                  const isSelected = selectedRepo === repo.fullName;
                  return (
                    <button
                      key={repo.id}
                      type="button"
                      onClick={() => handleSelectRepo(repo.fullName)}
                      className={`flex flex-col items-start rounded-xl border p-4 text-start transition-colors ${
                        isSelected
                          ? 'border-teal-600 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">{repo.name}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          {repo.private ? (lang === 'ar' ? 'خاص' : 'Private') : (lang === 'ar' ? 'عام' : 'Public')}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                        {repo.description || (lang === 'ar' ? 'لا يوجد وصف' : 'No description')}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Commit / Push Section */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'إرسال تعديل (Commit & Push)' : 'Commit Changes to Repository'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {selectedRepo ? `المستودع النشط: ${selectedRepo}` : 'يرجى اختيار مستودع أولاً'}
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'ar' ? 'مسار الملف في المستودع' : 'File Path'}
                  </label>
                  <input
                    type="text"
                    value={commitPath}
                    onChange={(e) => setCommitPath(e.target.value)}
                    placeholder="src/index.ts"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'ar' ? 'رسالة الالتزام (Commit Message)' : 'Commit Message'}
                  </label>
                  <input
                    type="text"
                    value={commitMsg}
                    onChange={(e) => setCommitMsg(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'ar' ? 'محتوى الملف' : 'File Content'}
                  </label>
                  <textarea
                    value={commitContent}
                    onChange={(e) => setCommitContent(e.target.value)}
                    rows={6}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => void handleCommit()}
                    disabled={loading || !selectedRepo || !commitPath.trim()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    <Send className="h-4 w-4" />
                    <span>{lang === 'ar' ? 'تنفيذ Commit ورفع التعديل' : 'Commit & Push File'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Repository Tree Section */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'ar' ? `محتويات المستودع (${repoTree.length} ملف)` : `Repository Files (${repoTree.length})`}
                </h2>
              </div>
              <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {repoTree.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'اختر مستودعاً لعرض شجرة الملفات.' : 'Select a repository to view file tree.'}
                  </p>
                ) : (
                  repoTree.map((item) => (
                    <div key={item.sha} className="flex items-center justify-between px-5 py-2.5 text-xs">
                      <div className="flex items-center gap-2 font-mono text-slate-800 dark:text-slate-200">
                        <FolderGit2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                        <span>{item.path}</span>
                      </div>
                      <span className="text-slate-400">{item.type}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
