import { installPlugin } from './api';
import { dice } from './dice';

export * from './api';

// لإضافة إضافة جديدة: استوردها وثبّتها هنا
installPlugin(dice);
