import dotenv from "dotenv"
dotenv.config()

import sequelize from "../config/database"
import Tour from "../models/tour"
import { ensureToursIndexSettings, syncToursBatchToMeili } from "../services/search"

async function run() {
  await sequelize.authenticate()
  await ensureToursIndexSettings()

  const tours = await Tour.findAll({ raw: true })
  await syncToursBatchToMeili(tours)

  console.log(`Synced ${tours.length} tours to Meilisearch.`)
  await sequelize.close()
  process.exit(0)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})