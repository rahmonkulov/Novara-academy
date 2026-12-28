// The address of a list of posts: /community?tab=new&topic=tests&place=I172675005
import {isTab, isTopic, placeKey, type Tab, type Topic} from './rules';

export type FeedState = {tab: Tab; topic: Topic | ''; place: string | null};

export function parseFeed(params: URLSearchParams): FeedState {
  const [tab, topic] = [params.get('tab'), params.get('topic')];
  return {tab: isTab(tab) ? tab : 'popular', topic: isTopic(topic) ? topic : '', place: placeKey(params.get('place'))};
}
export function feedSearch({tab, topic, place}: FeedState): string {
  const params = new URLSearchParams();
  if (tab !== 'popular') params.set('tab', tab);
  if (topic) params.set('topic', topic);
  if (place) params.set('place', place);
  return params.toString();
}
