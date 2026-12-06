package com.linguaflow.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.Subtitles
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.linguaflow.app.features.MainViewModel
import com.linguaflow.app.ui.components.StudioCard
import com.linguaflow.app.ui.screens.DashboardScreen
import com.linguaflow.app.ui.screens.DiagnosticsScreen
import com.linguaflow.app.ui.screens.GlossaryScreen
import com.linguaflow.app.ui.screens.HistoryScreen
import com.linguaflow.app.ui.screens.LanguageExplorerScreen
import com.linguaflow.app.ui.screens.LiveTranslateScreen
import com.linguaflow.app.ui.screens.ModelLibraryScreen
import com.linguaflow.app.ui.screens.PrivacyScreen
import com.linguaflow.app.ui.screens.QueueScreen
import com.linguaflow.app.ui.screens.SettingsScreen
import com.linguaflow.app.ui.screens.StudioScreen
import com.linguaflow.app.ui.screens.SubtitleEditorScreen
import com.linguaflow.app.ui.theme.LinguaflowTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            LinguaflowRoot()
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LinguaflowRoot(vm: MainViewModel = viewModel()) {
    val prefs by vm.preferences.collectAsStateWithLifecycle()
    val banner by vm.statusBanner.collectAsStateWithLifecycle()
    val navController = rememberNavController()
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: "dashboard"

    val navigateTo: (String) -> Unit = { route ->
        navController.navigate(route) {
            launchSingleTop = true
        }
    }

    LinguaflowTheme(darkTheme = prefs.darkTheme) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text("LINGUAFLOW") },
                    actions = {
                        IconButton(onClick = { navigateTo("hub") }) {
                            Icon(Icons.Default.Menu, contentDescription = "All Sections")
                        }
                    }
                )
            },
            bottomBar = {
                NavigationBar {
                    NavigationBarItem(
                        selected = currentRoute == "dashboard",
                        onClick = { navigateTo("dashboard") },
                        icon = { Icon(Icons.Default.Dashboard, contentDescription = null) },
                        label = { Text("Home") }
                    )
                    NavigationBarItem(
                        selected = currentRoute == "studio",
                        onClick = { navigateTo("studio") },
                        icon = { Icon(Icons.Default.Movie, contentDescription = null) },
                        label = { Text("Studio") }
                    )
                    NavigationBarItem(
                        selected = currentRoute == "live",
                        onClick = { navigateTo("live") },
                        icon = { Icon(Icons.Default.Mic, contentDescription = null) },
                        label = { Text("Live") }
                    )
                    NavigationBarItem(
                        selected = currentRoute == "subtitles",
                        onClick = { navigateTo("subtitles") },
                        icon = { Icon(Icons.Default.Subtitles, contentDescription = null) },
                        label = { Text("Editor") }
                    )
                    NavigationBarItem(
                        selected = currentRoute == "models",
                        onClick = { navigateTo("models") },
                        icon = { Icon(Icons.Default.Download, contentDescription = null) },
                        label = { Text("Models") }
                    )
                }
            }
        ) { innerPadding ->
            Column(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                if (banner != null) {
                    Snackbar(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        action = {
                            TextButton(onClick = { vm.dismissBanner() }) { Text("Dismiss") }
                        }
                    ) {
                        Text(banner!!)
                    }
                }

                NavHost(
                    navController = navController,
                    startDestination = "dashboard",
                    modifier = Modifier.weight(1f)
                ) {
                    composable("dashboard") { DashboardScreen(vm, navigateTo) }
                    composable("studio") { StudioScreen(vm, navigateTo) }
                    composable("live") { LiveTranslateScreen(vm) }
                    composable("subtitles") { SubtitleEditorScreen(vm) }
                    composable("models") { ModelLibraryScreen(vm) }
                    composable("languages") { LanguageExplorerScreen(vm) }
                    composable("queue") { QueueScreen(vm, navigateTo) }
                    composable("history") { HistoryScreen(vm, navigateTo) }
                    composable("glossary") { GlossaryScreen(vm) }
                    composable("settings") { SettingsScreen(vm) }
                    composable("privacy") { PrivacyScreen(vm) }
                    composable("diagnostics") { DiagnosticsScreen(vm) }
                    composable("hub") {
                        AllSectionsHubScreen(onSelect = navigateTo)
                    }
                }
            }
        }
    }
}

@Composable
private fun AllSectionsHubScreen(onSelect: (String) -> Unit) {
    val sections = listOf(
        "dashboard" to "Dashboard",
        "studio" to "Translation Studio",
        "live" to "Live Translate",
        "subtitles" to "Subtitle Editor",
        "models" to "Model Library",
        "languages" to "Language Explorer",
        "queue" to "Processing Queue",
        "history" to "Translation History",
        "glossary" to "Glossary & Translation Memory",
        "settings" to "Settings",
        "privacy" to "Privacy Center",
        "diagnostics" to "Diagnostics & About"
    )
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        item {
            Text(
                "All Studio Modules",
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.padding(bottom = 8.dp)
            )
        }
        items(sections) { (route, label) ->
            StudioCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(label, style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = { onSelect(route) }) { Text("Open") }
                }
            }
        }
    }
}
