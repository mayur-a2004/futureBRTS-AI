import { logger } from '@future-os/shared/logger';
import { CronJob } from 'cron';

interface CronJobConfig {
  name: string;
  schedule: string;
  handler: () => Promise<void>;
}

const jobs: CronJobConfig[] = [
  {
    name: 'daily-reward-claim',
    schedule: '0 0 * * *', // Midnight daily
    handler: async () => {
      logger.info('Running daily reward claim job');
      // Implementation would claim daily rewards for eligible users
    },
  },
  {
    name: 'weekly-streak-reset',
    schedule: '0 0 * * 0', // Midnight Sunday
    handler: async () => {
      logger.info('Running weekly streak reset job');
      // Implementation would reset streaks for inactive users
    },
  },
  {
    name: 'monthly-subscription-renewal',
    schedule: '0 0 1 * *', // 1st of month
    handler: async () => {
      logger.info('Running monthly subscription renewal job');
      // Implementation would process subscription renewals
    },
  },
  {
    name: 'daily-curriculum-sync',
    schedule: '0 2 * * *', // 2 AM daily
    handler: async () => {
      logger.info('Running daily curriculum sync job');
      // Implementation would sync curriculum from ERP
    },
  },
  {
    name: 'hourly-outbox-retry',
    schedule: '0 * * * *', // Every hour
    handler: async () => {
      logger.info('Running hourly outbox retry job');
      // Implementation would retry failed outbox events
    },
  },
];

let cronJobs: ReturnType<typeof CronJob>[] = [];

export function startCronJobs() {
  logger.info('Starting cron jobs');

  jobs.forEach(jobConfig => {
    const job = new CronJob(jobConfig.schedule, async () => {
      try {
        logger.info({ job: jobConfig.name }, 'Starting cron job');
        await jobConfig.handler();
        logger.info({ job: jobConfig.name }, 'Completed cron job');
      } catch (error) {
        logger.error('Cron job failed', { err: error, job: jobConfig.name });
      }
    });

    job.start();
    cronJobs.push(job);
    logger.info({ job: jobConfig.name, schedule: jobConfig.schedule }, 'Cron job scheduled');
  });

  logger.info(`Started ${cronJobs.length} cron jobs`);
}

export function stopCronJobs() {
  logger.info('Stopping cron jobs');
  cronJobs.forEach(job => job.stop());
  cronJobs = [];
}