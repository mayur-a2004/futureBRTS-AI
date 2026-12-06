import { createTRPCReact } from '@trpc/react-query';
import type { AppRouter } from '@future-os/api';

export const trpc = createTRPCReact<AppRouter>();