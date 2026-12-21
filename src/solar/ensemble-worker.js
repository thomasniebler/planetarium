import { runFlyby } from './ensemble.js';

self.onmessage = ({ data }) => self.postMessage(runFlyby(data));
