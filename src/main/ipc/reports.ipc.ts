import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import {
  DashboardReportQueryDtoSchema,
  ExportReportDtoSchema,
} from '@shared/contracts';
import { AppContainer } from '@main/container';
import { registerIpcHandler } from './register-handlers';

export function registerReportsIpc(container: AppContainer): void {
  const { reportService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.REPORTS_DASHBOARD,
    DashboardReportQueryDtoSchema,
    'reports:view_dashboard',
    sessionService,
    (dto) => reportService.getDashboardMetrics(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.REPORTS_EXPORT,
    ExportReportDtoSchema,
    'reports:export',
    sessionService,
    (dto) => reportService.exportReport(dto)
  );
}
