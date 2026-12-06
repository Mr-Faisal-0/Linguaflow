package com.linguaflow.app

import android.app.Application
import com.linguaflow.app.data.AppDatabase

class LinguaflowApp : Application() {
    override fun onCreate() {
        super.onCreate()
        AppDatabase.getInstance(this)
    }
}
