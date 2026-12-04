export interface Shortcut {
  title: string;
  url: string;
}
export const sites = [
  { title: 'YouTube', url: 'https://www.youtube.com/', icon: 'youtube' },
  { title: 'Gmail', url: 'https://mail.google.com/', icon: 'gmail' },
  { title: 'Google', url: 'https://www.google.com/', icon: 'google' },
  { title: 'GitHub', url: 'https://github.com/', icon: 'github' },
  { title: 'Netflix', url: 'https://www.netflix.com/', icon: 'netflix' },
] as const;
