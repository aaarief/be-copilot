const { predictAnomaly, processNewPrediction } = require("./prediction.core");
const { predictAllMachines } = require("./batch.service");
const {
  getAllMachinesFullData,
  getMachineById,
  formatResponse,
} = require("./dataAccess.service");

module.exports = {
  predictAnomaly,
  predictAllMachines,
  getAllMachinesFullData,
  getMachineById,
  formatResponse,
};
