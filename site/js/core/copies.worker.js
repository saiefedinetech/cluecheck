import { findCopies } from './image.js';
onmessage = ({ data }) => postMessage(findCopies(data.grey, data.w, data.h));
