import { DATA_ATTRIBUTE, STYLE_ELEMENT_ID } from '../shared/constants';

const EXTENSION_LINK_ATTRIBUTE = `${DATA_ATTRIBUTE}-link`;

const isExtensionNode = (node: Node): boolean =>
  node instanceof Element &&
  (node.hasAttribute(DATA_ATTRIBUTE) ||
    node.hasAttribute(EXTENSION_LINK_ATTRIBUTE) ||
    node.id === STYLE_ELEMENT_ID);

const isExtensionOnlyMutation = (mutation: MutationRecord): boolean => {
  const nodes = [...mutation.addedNodes, ...mutation.removedNodes];
  return nodes.length > 0 && nodes.every(isExtensionNode);
};

export const startDomObserver = (
  onDomChange: () => void,
  debounceMs = 150
): MutationObserver => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = (): void => {
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      onDomChange();
    }, debounceMs);
  };
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (
        mutation.type === 'childList' &&
        mutation.addedNodes.length > 0 &&
        !isExtensionOnlyMutation(mutation)
      ) {
        schedule();
        return;
      }
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  return observer;
};

export const startSpaWatcher = (
  onNavigate: () => void,
  intervalMs = 500
): ReturnType<typeof setInterval> => {
  let lastUrl = window.location.href;
  return setInterval(() => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      onNavigate();
    }
  }, intervalMs);
};
