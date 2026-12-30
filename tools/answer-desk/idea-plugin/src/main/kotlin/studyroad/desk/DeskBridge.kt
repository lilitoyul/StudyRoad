package studyroad.desk

import com.intellij.openapi.Disposable
import com.intellij.openapi.components.Service
import com.intellij.openapi.components.service
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.startup.ProjectActivity
import com.intellij.openapi.wm.ToolWindow
import com.intellij.openapi.wm.ToolWindowFactory
import com.intellij.openapi.wm.ToolWindowManager
import com.intellij.ui.content.ContentFactory
import com.intellij.ui.jcef.JBCefApp
import com.intellij.ui.jcef.JBCefBrowser
import com.intellij.util.concurrency.AppExecutorUtil
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import javax.swing.JLabel
import javax.swing.SwingConstants

private const val WINDOW = "StudyRoad 答题台"
private val safeURL = Regex("""http://127\.0\.0\.1:([0-9]{1,5})/#desk=[a-f0-9]{64}""")
private val nonce = Regex("[a-f0-9]{16}")
private fun root(project: Project): Path? = project.basePath?.let { Path.of(it) }
private fun isStudyRoad(project: Project): Boolean =
    root(project)?.resolve("tools/answer-desk/desk.cjs")?.let { Files.isRegularFile(it) } == true

class DeskStartup : ProjectActivity {
    override suspend fun execute(project: Project) {
        if (isStudyRoad(project)) project.service<DeskBridge>().start()
    }
}

@Service(Service.Level.PROJECT)
class DeskBridge(private val project: Project) : Disposable {
    private var poller: ScheduledFuture<*>? = null
    private var browser: JBCefBrowser? = null
    @Volatile private var last: String? = null

    fun start() {
        if (poller != null) return
        poller = AppExecutorUtil.getAppScheduledExecutorService().scheduleWithFixedDelay(
            { try { checkRequest() } catch (_: Exception) { /* browser fallback remains available */ } },
            0, 700, TimeUnit.MILLISECONDS
        )
    }

    private fun checkRequest() {
        if (project.isDisposed) return
        val folder = root(project)?.resolve(".studyroad-private/answer-desk") ?: return
        val request = folder.resolve("ide-request.txt")
        if (!Files.isRegularFile(request) || Files.size(request) > 300) return
        if (Duration.between(Files.getLastModifiedTime(request).toInstant(), Instant.now()).seconds > 25) return
        val message = Files.readString(request)
        if (message == last) return
        val lines = message.trimEnd().lines()
        if (lines.size != 2 || !nonce.matches(lines[0])) return
        val matches = safeURL.matchEntire(lines[1]) ?: return
        val port = matches.groupValues[1].toIntOrNull() ?: return
        if (port !in 1..65535) return
        val url = lines[1]
        last = message
        val manager = ToolWindowManager.getInstance(project)
        manager.invokeLater {
            if (project.isDisposed || !JBCefApp.isSupported()) return@invokeLater
            val window = manager.getToolWindow(WINDOW) ?: return@invokeLater
            window.activate({
                val view = browser ?: return@activate
                view.loadURL(url)
                // Acknowledge only after the embedded browser receives the URL.
                AppExecutorUtil.getAppExecutorService().execute {
                    try {
                        val temp = folder.resolve("ide-ack-" + UUID.randomUUID() + ".tmp")
                        Files.writeString(temp, message)
                        try {
                            Files.move(temp, folder.resolve("ide-ack.txt"), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
                        } catch (_: java.nio.file.AtomicMoveNotSupportedException) {
                            Files.move(temp, folder.resolve("ide-ack.txt"), StandardCopyOption.REPLACE_EXISTING)
                        }
                    } catch (_: Exception) { /* normal browser fallback */ }
                }
            }, true)
        }
    }

    fun connect(view: JBCefBrowser) { browser = view }
    override fun dispose() { poller?.cancel(false); poller = null; browser = null }
}

class DeskToolWindow : ToolWindowFactory, DumbAware {
    override suspend fun isApplicableAsync(project: Project): Boolean = isStudyRoad(project)
    override fun createToolWindowContent(project: Project, toolWindow: ToolWindow) {
        val factory = ContentFactory.getInstance()
        if (!JBCefApp.isSupported()) {
            val content = factory.createContent(JLabel("JCEF 不可用，CLI 将打开系统浏览器。", SwingConstants.CENTER), "", false)
            toolWindow.contentManager.addContent(content)
            return
        }
        val view = JBCefBrowser()
        view.loadHTML("<html><body style='font-family:sans-serif;padding:24px'><h2>StudyRoad 答题台</h2><p>等待 Codex CLI 出题。新答卷将自动显示在这里。</p></body></html>")
        val content = factory.createContent(view.component, "", false)
        content.setDisposer(view)
        toolWindow.contentManager.addContent(content)
        project.service<DeskBridge>().connect(view)
    }
}
