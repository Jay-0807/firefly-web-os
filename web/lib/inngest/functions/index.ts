import 'server-only';
import { reviewSubmittedTask } from './task-review';
import { theaterMeetingDiscussion } from './theater-meeting';
import { theaterOverloadDetector } from './theater-overload';

export const functions = [reviewSubmittedTask, theaterMeetingDiscussion, theaterOverloadDetector];
