import 'server-only';
import { Inngest, EventSchemas } from 'inngest';

export type InngestEventMap = {
  'task/submitted': {
    data: {
      orgId: string;
      taskId: string;
      submittedByEmployeeId: string;
    };
  };
  'task/reviewed': {
    data: {
      orgId: string;
      taskId: string;
      decision: 'approve' | 'reject';
      reviewerEmployeeId: string;
    };
  };
  'task/decomposed': {
    data: {
      orgId: string;
      parentTaskId: string;
      childTaskIds: string[];
    };
  };
  'a2a/sent': {
    data: {
      orgId: string;
      messageId: string;
      conversationThreadId: string;
    };
  };
  'a2a/deadlock': {
    data: {
      orgId: string;
      conversationThreadId: string;
      rounds: number;
    };
  };
  'sop/execute': {
    data: {
      orgId: string;
      sopId: string;
      triggerTaskId: string;
    };
  };
  'theater/meeting.start': {
    data: {
      orgId: string;
      meetingId: string;
      topic: string;
      participantIds: string[];
    };
  };
  'theater/overload.scan': {
    data: {
      orgId: string;
    };
  };
};

export const inngest = new Inngest({
  id: 'org-neural-mesh',
  schemas: new EventSchemas().fromRecord<InngestEventMap>(),
});
