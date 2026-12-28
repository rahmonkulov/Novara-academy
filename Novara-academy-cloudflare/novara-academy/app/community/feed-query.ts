// The address of a list of posts: /community?tab=open&sort=new&topic=tests&q=ielts
import {LIMITS, cleanLine, isSort, isTab, isTopic, usualSort, type Sort, type Tab, type Topic} from './rules';

export type FeedState = {tab: Tab; sort: Sort; topic: Topic | ''; q: string};

export const cleanSearch = (text: unknown): string => cleanLine(text).slice(0, LIMITS.search);
export function parseFeed(params: URLSearchParams): FeedState {
  const [given, sort, topic] = [params.get('tab'), params.get('sort'), params.get('topic')];
  const tab = isTab(given) ? given : 'all';
  return {tab, sort: isSort(sort) ? sort : usualSort(tab), topic: isTopic(topic) ? topic : '', q: cleanSearch(params.get('q'))};
}
export function feedSearch({tab, sort, topic, q}: FeedState): string {
  const params = new URLSearchParams();
  if (tab !== 'all') params.set('tab', tab);
  if (sort !== usualSort(tab)) params.set('sort', sort);
  if (topic) params.set('topic', topic);
  if (q) params.set('q', q);
  return params.toString();
}
export const tabHref = (tab: Tab): string => `/community${tab === 'all' ? '' : `?tab=${tab}`}`;
