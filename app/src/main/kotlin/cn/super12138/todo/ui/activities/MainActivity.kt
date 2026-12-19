package cn.super12138.todo.ui.activities

import android.os.Bundle
import android.content.Intent
import android.view.WindowManager
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldValue
import androidx.compose.material3.adaptive.navigationsuite.rememberNavigationSuiteScaffoldState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import androidx.navigation3.runtime.NavKey
import cn.super12138.todo.constants.Constants
import cn.super12138.todo.logic.TaskRepository
import cn.super12138.todo.logic.model.TaskViewConfig
import cn.super12138.todo.ui.VerveDoDefaults
import cn.super12138.todo.ui.components.Confetti
import cn.super12138.todo.ui.navigation.TopLevelBackStack
import cn.super12138.todo.ui.navigation.TopNavigation
import cn.super12138.todo.ui.navigation.VerveDoDestinations
import cn.super12138.todo.ui.navigation.VerveDoScreen
import cn.super12138.todo.ui.navigation.openWidgetCollection
import cn.super12138.todo.ui.theme.VerveDoTheme
import cn.super12138.todo.utils.VibrationUtils
import cn.super12138.todo.utils.configureEdgeToEdge
import cn.super12138.todo.utils.isDark
import cn.super12138.todo.utils.updateTaskWidgets
import com.kyant.m3color.dynamiccolor.ColorSpec
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.first
import org.koin.android.ext.android.get
import org.koin.android.scope.AndroidScopeComponent
import org.koin.androidx.scope.activityRetainedScope
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.scope.Scope

class MainActivity : AppCompatActivity(), AndroidScopeComponent {
    override val scope: Scope by activityRetainedScope()

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        configureEdgeToEdge()
        super.onCreate(savedInstanceState)

        if (android.os.Build.VERSION.SDK_INT >= 33) {
            val prefs = cn.super12138.todo.logic.reminders.TaskReminders.preferences(this)
            if (!prefs.getBoolean("permissionAsked", false)) {
                prefs.edit().putBoolean("permissionAsked", true).apply()
                requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 71)
            }
        }
        lifecycleScope.launch { updateTaskWidgets(this@MainActivity) }

        val backStack: TopLevelBackStack<NavKey> = get()
        if (savedInstanceState == null) openWidgetTask(intent)

        setContent {
            val mainViewModel: MainViewModel = koinViewModel()

            LaunchedEffect(mainViewModel) {
                mainViewModel.launcherAppearance.collect { settings ->
                    val index = when {
                        !settings.dynamicColor -> cn.super12138.todo.LauncherAccent.closest(settings.themeColor)
                        android.os.Build.VERSION.SDK_INT >= 31 -> 7
                        else -> 0
                    }
                    cn.super12138.todo.LauncherAccent.select(this@MainActivity, index)
                }
            }
            val appearanceUiState by mainViewModel.appearanceUiState.collectAsStateWithLifecycle()
            val secureMode by mainViewModel.secureModeFlow.collectAsStateWithLifecycle(Constants.PREF_SECURE_MODE_DEFAULT)
            val hapticFeedback by mainViewModel.hapticFeedbackFlow.collectAsStateWithLifecycle(
                initialValue = Constants.PREF_HAPTIC_FEEDBACK_DEFAULT
            )
            val previewColorSystem by mainViewModel.previewColorSystemFlow.collectAsStateWithLifecycle(
                initialValue = Constants.PREF_PREVIEW_COLOR_SYSTEM_DEFAULT
            )
            val isConfettiVisible by mainViewModel.isConfettiVisible

            val navigationScaffoldState = rememberNavigationSuiteScaffoldState()
            val specVersion = remember(previewColorSystem) {
                if (previewColorSystem) ColorSpec.SpecVersion.SPEC_2025 else ColorSpec.SpecVersion.SPEC_2021
            }

            val isDark = appearanceUiState.darkMode.isDark()
            // 配置状态栏和底部导航栏的颜色（在用户切换深色模式时）
            // https://github.com/dn0ne/lotus/blob/master/app/src/main/java/com/dn0ne/player/MainActivity.kt#L266
            LaunchedEffect(appearanceUiState.darkMode) {
                WindowCompat.getInsetsController(window, window.decorView).apply {
                    isAppearanceLightStatusBars = !isDark
                    isAppearanceLightNavigationBars = !isDark
                }
            }

            // 安全模式相关配置
            LaunchedEffect(secureMode) {
                if (secureMode) {
                    window.setFlags(
                        WindowManager.LayoutParams.FLAG_SECURE,
                        WindowManager.LayoutParams.FLAG_SECURE
                    )
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                }
            }

            LaunchedEffect(hapticFeedback) { VibrationUtils.setEnabled(hapticFeedback) }

            // 当BackStack出现非顶层路由时，隐藏底部导航栏
            LaunchedEffect(backStack.backStack.lastOrNull()) {
                val isTopLevel =
                    backStack.backStack.lastOrNull() in VerveDoDestinations.entries.map { it.route }
                if (isTopLevel) {
                    if (navigationScaffoldState.currentValue != NavigationSuiteScaffoldValue.Visible) navigationScaffoldState.show()
                } else {
                    if (navigationScaffoldState.currentValue != NavigationSuiteScaffoldValue.Hidden) navigationScaffoldState.hide()
                }
            }

            VerveDoTheme(
                color = if (appearanceUiState.dynamicColor) null else androidx.compose.ui.graphics.Color(appearanceUiState.themeColor),
                darkTheme = isDark,
                pureBlackMode = appearanceUiState.pureBlackMode,
                style = appearanceUiState.paletteStyle,
                contrastLevel = appearanceUiState.contrastLevel,
                dynamicColor = appearanceUiState.dynamicColor,
                specVersion = specVersion
            ) {
                Surface(
                    color = VerveDoDefaults.Colors.Background,
                    modifier = Modifier.fillMaxSize()
                ) {
                    val view = LocalView.current
                    NavigationSuiteScaffold(
                        state = navigationScaffoldState,
                        navigationSuiteItems = {
                            VerveDoDestinations.entries.forEach { destination ->
                                val selected = destination.route == backStack.topLevelKey
                                item(
                                    icon = {
                                        Crossfade(selected) {
                                            if (it) {
                                                Icon(
                                                    painter = painterResource(destination.selectedIcon),
                                                    contentDescription = null
                                                )
                                            } else {
                                                Icon(
                                                    painter = painterResource(destination.icon),
                                                    contentDescription = null
                                                )
                                            }
                                        }
                                    },
                                    label = { Text(stringResource(destination.label)) },
                                    selected = selected,
                                    onClick = {
                                        VibrationUtils.performHapticFeedback(view)
                                        backStack.addTopLevel(destination.route)
                                    }
                                )
                            }
                        },
                        containerColor = VerveDoDefaults.Colors.Background,
                        modifier = Modifier.fillMaxSize()
                    ) {
                        androidx.compose.foundation.layout.Column(Modifier.fillMaxSize()) {
                            androidx.compose.foundation.layout.Box(Modifier.weight(1f)) {
                                TopNavigation(backStack = backStack, modifier = Modifier.fillMaxSize())
                            }
                            cn.super12138.todo.ui.components.AppSyncAttention()
                        }
                    }
                    Confetti(
                        visible = isConfettiVisible,
                        onVisibilityChange = { mainViewModel.setConfettiVisibility(it) },
                        modifier = Modifier.fillMaxSize()
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        openWidgetTask(intent)
    }

    private fun openWidgetTask(intent: Intent) {
        intent.getStringExtra(EXTRA_WIDGET_CONFIGURATION)?.let { configuration ->
            intent.removeExtra(EXTRA_WIDGET_CONFIGURATION)
            val stack: TopLevelBackStack<NavKey> = get()
            stack.openWidgetCollection(TaskViewConfig.decode(configuration))
        }

        val taskId = intent.getIntExtra(EXTRA_WIDGET_TASK_ID, -1)
        if (taskId < 0) return
        intent.removeExtra(EXTRA_WIDGET_TASK_ID)
        lifecycleScope.launch {
            val task = get<TaskRepository>().getAllTasks().first().find { it.id == taskId } ?: return@launch
            val backStack: TopLevelBackStack<NavKey> = get()
            val current = backStack.backStack.lastOrNull() as? VerveDoScreen.TaskDetail
            if (current?.taskId != taskId) {
                backStack.add(VerveDoScreen.TaskDetail(task.id))
            }
        }
    }

    companion object {
        const val EXTRA_WIDGET_TASK_ID = "widget_task_id"
        const val EXTRA_WIDGET_CONFIGURATION = "task_view_configuration"
    }

    override fun onStop() {
        super.onStop()
        lifecycleScope.launch {
            // Also refresh settings and bulk restores that bypass TaskRepository.
            (application as cn.super12138.todo.VerveDoApp).refreshTaskWidgets()
        }
    }
}
