import { MOCK_OTP } from '@agriconnect/shared';
import type { AgriApi } from './api-contract';
import { DemoStore } from './demo-store';

export interface DemoPersistence {
  load(): string | null;
  save(state: string): void;
  clear(): void;
}

let persistence: DemoPersistence | null = null;
let storeSingleton: DemoStore | null = null;

/** Optional persistence adapter (used by the admin web app to keep demo edits across reloads). */
export function configureDemoPersistence(adapter: DemoPersistence | null): void {
  persistence = adapter;
  storeSingleton = null;
}

function getStore(): DemoStore {
  if (storeSingleton) return storeSingleton;
  const store = new DemoStore();
  let loaded = false;
  if (persistence) {
    try {
      const raw = persistence.load();
      if (raw) loaded = store.importState(raw);
    } catch {
      loaded = false;
    }
  }
  if (!loaded) store.init();
  storeSingleton = store;
  return store;
}

function persist(): void {
  if (!persistence || !storeSingleton) return;
  try {
    persistence.save(storeSingleton.exportState());
  } catch {
    // Storage quota errors should never break the demo flow.
  }
}

const read = <T,>(fn: (s: DemoStore) => T | Promise<T>): Promise<T> => Promise.resolve().then(() => fn(getStore()));
const mutate = <T,>(fn: (s: DemoStore) => T | Promise<T>): Promise<T> =>
  Promise.resolve()
    .then(() => fn(getStore()))
    .then((result) => {
      persist();
      return result;
    });

export function createDemoApi(): AgriApi {
  return {
    mode: 'demo',

    auth: {
      getCurrentProfile: () => read((s) => s.getCurrentProfile()),
      onAuthStateChange: (cb) => getStore().onAuthStateChange(cb),
      signInWithPassword: (email, password) => mutate((s) => s.signInWithPassword(email, password)),
      lookupPhone: (phone) => read((s) => s.lookupPhone(phone)),
      verifyPhoneOtp: (phone, code) => mutate((s) => s.verifyPhoneOtp(phone, code)),
      registerFarmer: (input) => mutate((s) => s.registerFarmer(input)),
      signOut: () => mutate((s) => s.signOut()),
    },

    catalog: {
      listCategories: () => read((s) => s.listCategories()),
      listBrands: () => read((s) => s.listBrands()),
      listProducts: (filters) => read((s) => s.listProducts(filters)),
      getProduct: (id) => read((s) => s.getProduct(id)),
      listCrops: () => read((s) => s.listCrops()),
      getCropCalendars: () => read((s) => s.getCropCalendars()),
    },

    locations: {
      listVillages: () => read((s) => s.listVillages()),
    },

    farmers: {
      getByProfile: (profileId) => read((s) => s.getFarmerByProfile(profileId)),
      getById: (farmerId) => read((s) => s.getFarmerById(farmerId)),
      list: (params) => read((s) => s.listFarmers(params)),
      register: (input, registeredBy) => mutate((s) => s.registerFarmerByStaff(input, registeredBy)),
      setActive: (farmerId, isActive) => mutate((s) => s.setFarmerActive(farmerId, isActive)),
      update: (farmerId, patch) => mutate((s) => s.updateFarmer(farmerId, patch)),
    },

    orders: {
      list: (params) => read((s) => s.listOrders(params)),
      get: (orderId) => read((s) => s.getOrder(orderId)),
      place: (input) => mutate((s) => s.placeOrder(input)),
      updateStatus: (input) => mutate((s) => s.updateOrderStatus(input)),
      cancel: (orderId, reason, actor) => mutate((s) => s.cancelOrder(orderId, reason, actor)),
    },

    inventory: {
      list: (params) => read((s) => s.listInventory(params)),
      adjust: (input) => mutate((s) => s.adjustStock(input)),
      ledger: (params) => read((s) => s.listStockLedger(params)),
    },

    commissions: {
      summaryForProfile: (profileId, range) => read((s) => s.commissionSummaryForProfile(profileId, range)),
      listAll: (params) => read((s) => s.listCommissionEntries(params)),
      setStatus: (entryId, status) => mutate((s) => s.setCommissionStatus(entryId, status)),
      listRules: () => read((s) => s.listCommissionRules()),
      saveRule: (input) => mutate((s) => s.saveCommissionRule(input)),
      deleteRule: (ruleId) => mutate((s) => s.deleteCommissionRule(ruleId)),
    },

    attendance: {
      getToday: (profileId) => read((s) => s.getTodayAttendance(profileId)),
      checkIn: (input) => mutate((s) => s.checkIn(input)),
      checkOut: (profileId) => mutate((s) => s.checkOut(profileId)),
      list: (params) => read((s) => s.listAttendance(params)),
    },

    visits: {
      listSchedules: (params) => read((s) => s.listVisitSchedules(params)),
      complete: (input) => mutate((s) => s.completeVisit(input)),
      listReports: (params) => read((s) => s.listVisitReports(params)),
      generateTimetable: (agronomistId, days) => mutate((s) => s.generateTimetable(agronomistId, days)),
    },

    queries: {
      list: (params) => read((s) => s.listQueries(params)),
      create: (input) => mutate((s) => s.createQuery(input)),
      start: (queryId, profile) => mutate((s) => s.startQuery(queryId, profile)),
      resolve: (queryId, note, profile) => mutate((s) => s.resolveQuery(queryId, note, profile)),
    },

    consultations: {
      list: (profile) => read((s) => s.listConsultations(profile)),
      create: (input) => mutate((s) => s.createConsultation(input)),
      update: (consultationId, patch, profile) => mutate((s) => s.updateConsultation(consultationId, patch, profile)),
    },

    notifications: {
      list: (profileId) => read((s) => s.listNotifications(profileId)),
      markRead: (profileId, id) => mutate((s) => s.markNotificationsRead(profileId, id)),
    },

    dashboard: {
      farmer: (profileId) => read((s) => s.farmerDashboard(profileId)),
      cp: (profileId) => read((s) => s.cpDashboard(profileId)),
      agronomist: (profileId) => read((s) => s.agronomistDashboard(profileId)),
      admin: () => read((s) => s.adminDashboard()),
    },

    admin: {
      listUsers: (role) => read((s) => s.listUsers(role)),
      createUser: (input) => mutate((s) => s.createUser(input)),
      setUserActive: (profileId, isActive) => mutate((s) => s.setUserActive(profileId, isActive)),
      updateUser: (profileId, patch) => mutate((s) => s.updateUser(profileId, patch)),
      setAgronomistVillages: (agronomistId, villageIds) => mutate((s) => s.setAgronomistVillages(agronomistId, villageIds)),
      saveVillage: (input) => mutate((s) => s.saveVillage(input)),
      setVillageActive: (villageId, isActive) => mutate((s) => s.setVillageActive(villageId, isActive)),
      assignVillageCp: (villageId, cpId) => mutate((s) => s.assignVillageCp(villageId, cpId)),
      saveCategory: (input) => mutate((s) => s.saveCategory(input)),
      saveBrand: (input) => mutate((s) => s.saveBrand(input)),
      deleteBrand: (brandId) => mutate((s) => s.deleteBrand(brandId)),
      saveProduct: (input) => mutate((s) => s.saveProduct(input)),
      setProductActive: (productId, isActive) => mutate((s) => s.setProductActive(productId, isActive)),
      saveVariant: (input) => mutate((s) => s.saveVariant(input)),
      setVariantActive: (variantId, isActive) => mutate((s) => s.setVariantActive(variantId, isActive)),
      saveCrop: (input) => mutate((s) => s.saveCrop(input)),
      saveCropStage: (input) => mutate((s) => s.saveCropStage(input)),
      deleteCropStage: (stageId) => mutate((s) => s.deleteCropStage(stageId)),
      saveCropProblem: (input) => mutate((s) => s.saveCropProblem(input)),
      deleteCropProblem: (problemId) => mutate((s) => s.deleteCropProblem(problemId)),
      saveCropSolution: (input) => mutate((s) => s.saveCropSolution(input)),
      deleteCropSolution: (solutionId) => mutate((s) => s.deleteCropSolution(solutionId)),
      addFarmerCrop: (farmerId, cropId, season, year) => mutate((s) => s.addFarmerCrop(farmerId, cropId, season, year)),
      removeFarmerCrop: (farmerId, cropId) => mutate((s) => s.removeFarmerCrop(farmerId, cropId)),
      resetDemo: () =>
        mutate((s) => {
          s.init();
          if (persistence) persistence.clear();
        }),
    },

    reports: {
      get: (reportId, range) => read((s) => s.getReport(reportId, range)),
    },

    storage: {
      // In demo mode the picked local file URI is used directly as the image source.
      upload: (_bucket, uri) => Promise.resolve(uri),
    },
  };
}

export const DEMO_MOCK_OTP = MOCK_OTP;
