import UIKit
import WebKit

final class BrowserViewController: UIViewController, WKNavigationDelegate, UITextFieldDelegate, WKScriptMessageHandler {
    private var webView: WKWebView!
    private let toolbar = UIView()
    private let bottomBar = UIStackView()
    private let urlField = UITextField()
    private let themeButton = UIButton(type: .system)
    private let progressBar = UIProgressView(progressViewStyle: .bar)
    private var barButtons: [UIButton] = []
    private var darkMode = true
    private var progressObs: NSKeyValueObservation?

    override func viewDidLoad() {
        super.viewDidLoad()
        darkMode = UserDefaults.standard.string(forKey: "veinTheme") != "light"

        let contentController = WKUserContentController()
        contentController.add(self, name: "veinTheme")
        let cfg = WKWebViewConfiguration()
        cfg.userContentController = contentController

        let rules = """
        [
          {"trigger":{"url-filter":".*doubleclick\\\\.net.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*googlesyndication\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*googleadservices\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*google-analytics\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*googletagmanager\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*taboola\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*outbrain\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*criteo\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*adnxs\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*amazon-adsystem\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*popads\\\\.net.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*propellerads\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*exoclick\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*adsterra\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*ads-fa\\\\.spotify\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*analytics\\\\.spotify\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*adeventtracker\\\\.spotify\\\\.com.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*spclient\\\\.wg\\\\.spotify\\\\.com/ads/.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*youtube\\\\.com/api/stats/ads.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*youtube\\\\.com/pagead/.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*/audio-ads/.*"},"action":{"type":"block"}},
          {"trigger":{"url-filter":".*/pagead/.*"},"action":{"type":"block"}}
        ]
        """
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "veinAdblock", encodedContentRuleList: rules) { list, _ in
            if let list = list {
                DispatchQueue.main.async {
                    contentController.add(list)
                }
            }
        }

        webView = WKWebView(frame: .zero, configuration: cfg)
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.translatesAutoresizingMaskIntoConstraints = false

        toolbar.translatesAutoresizingMaskIntoConstraints = false
        urlField.translatesAutoresizingMaskIntoConstraints = false
        urlField.placeholder = "Search or enter URL"
        urlField.autocapitalizationType = .none
        urlField.autocorrectionType = .no
        urlField.keyboardType = .URL
        urlField.returnKeyType = .go
        urlField.layer.cornerRadius = 8
        urlField.leftView = UIView(frame: CGRect(x: 0, y: 0, width: 10, height: 1))
        urlField.leftViewMode = .always
        urlField.delegate = self

        themeButton.translatesAutoresizingMaskIntoConstraints = false
        themeButton.setTitle("T", for: .normal)
        themeButton.titleLabel?.font = .systemFont(ofSize: 15, weight: .semibold)
        themeButton.addTarget(self, action: #selector(toggleTheme), for: .touchUpInside)

        progressBar.translatesAutoresizingMaskIntoConstraints = false
        progressBar.isHidden = true

        bottomBar.translatesAutoresizingMaskIntoConstraints = false
        bottomBar.axis = .horizontal
        bottomBar.distribution = .fillEqually

        let items: [(String, Selector)] = [
            ("<", #selector(goBack)),
            (">", #selector(goForward)),
            ("HOME", #selector(goHome)),
            ("R", #selector(reloadPage)),
            ("EXPEL", #selector(openExpel))
        ]
        for (label, sel) in items {
            let b = UIButton(type: .system)
            b.setTitle(label, for: .normal)
            b.titleLabel?.font = .systemFont(ofSize: 12, weight: .semibold)
            b.addTarget(self, action: sel, for: .touchUpInside)
            barButtons.append(b)
            bottomBar.addArrangedSubview(b)
        }

        toolbar.addSubview(urlField)
        toolbar.addSubview(themeButton)
        view.addSubview(toolbar)
        view.addSubview(progressBar)
        view.addSubview(webView)
        view.addSubview(bottomBar)

        NSLayoutConstraint.activate([
            toolbar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            toolbar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            toolbar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            toolbar.heightAnchor.constraint(equalToConstant: 52),

            urlField.leadingAnchor.constraint(equalTo: toolbar.leadingAnchor, constant: 12),
            urlField.centerYAnchor.constraint(equalTo: toolbar.centerYAnchor),
            urlField.heightAnchor.constraint(equalToConstant: 36),

            themeButton.leadingAnchor.constraint(equalTo: urlField.trailingAnchor, constant: 8),
            themeButton.trailingAnchor.constraint(equalTo: toolbar.trailingAnchor, constant: -10),
            themeButton.centerYAnchor.constraint(equalTo: toolbar.centerYAnchor),
            themeButton.widthAnchor.constraint(equalToConstant: 36),

            progressBar.topAnchor.constraint(equalTo: toolbar.bottomAnchor),
            progressBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progressBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            progressBar.heightAnchor.constraint(equalToConstant: 2),

            webView.topAnchor.constraint(equalTo: progressBar.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: bottomBar.topAnchor),

            bottomBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bottomBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bottomBar.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            bottomBar.heightAnchor.constraint(equalToConstant: 46)
        ])

        progressObs = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] wv, _ in
            guard let self = self else { return }
            self.progressBar.isHidden = wv.estimatedProgress >= 1.0
            self.progressBar.setProgress(Float(wv.estimatedProgress), animated: true)
        }

        applyTheme()
        goHome()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "veinTheme", let mode = message.body as? String else { return }
        darkMode = mode != "light"
        UserDefaults.standard.set(darkMode ? "dark" : "light", forKey: "veinTheme")
        applyTheme()
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        textField.resignFirstResponder()
        navigate(textField.text ?? "")
        return true
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if let url = webView.url, url.isFileURL {
            urlField.text = ""
        } else {
            urlField.text = webView.url?.absoluteString
            let mode = darkMode ? "dark" : "light"
            let js = "(function(){var m='\(mode)';document.documentElement.style.colorScheme=m;var h=(location.hostname||'').toLowerCase();if(h==='github.com'||h.endsWith('.github.com')){document.documentElement.setAttribute('data-color-mode',m);document.documentElement.setAttribute('data-dark-theme',m);document.documentElement.setAttribute('data-light-theme',m);return;}if(h==='www.youtube.com'||h==='youtube.com'){if(m==='dark')document.documentElement.setAttribute('dark','');else document.documentElement.removeAttribute('dark');return;}var s=document.getElementById('vein-t');if(s)s.remove();var b=getComputedStyle(document.body||document.documentElement).backgroundColor||'';var r=b.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/i);var lum=r?(0.2126*r[1]+0.7152*r[2]+0.0722*r[3])/255:1;if((m==='dark'&&lum>0.62)||(m==='light'&&lum<0.24)){s=document.createElement('style');s.id='vein-t';s.textContent='html{filter:invert(0.92) hue-rotate(180deg)!important;}img,video,picture,canvas,svg image{filter:invert(1) hue-rotate(180deg)!important;}';(document.head||document.documentElement).appendChild(s);}})();"
            webView.evaluateJavaScript(js)
        }
    }

    private func navigate(_ raw: String) {
        let q = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        let target: String
        if q.hasPrefix("http://") || q.hasPrefix("https://") {
            target = q
        } else if q.contains(".") && !q.contains(" ") {
            target = "https://\(q)"
        } else {
            let encoded = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? q
            target = "https://duckduckgo.com/?q=\(encoded)"
        }
        if let url = URL(string: target) {
            webView.load(URLRequest(url: url))
        }
    }

    private func applyTheme() {
        let bg = darkMode ? UIColor(red: 0.027, green: 0.035, blue: 0.051, alpha: 1) : .white
        let fg = darkMode ? UIColor(red: 0.96, green: 0.97, blue: 1, alpha: 1) : UIColor(red: 0.04, green: 0.05, blue: 0.06, alpha: 1)
        let field = darkMode ? UIColor(red: 0.07, green: 0.086, blue: 0.118, alpha: 1) : UIColor(red: 0.95, green: 0.96, blue: 0.97, alpha: 1)
        overrideUserInterfaceStyle = darkMode ? .dark : .light
        view.backgroundColor = bg
        toolbar.backgroundColor = bg
        webView.backgroundColor = bg
        webView.scrollView.backgroundColor = bg
        urlField.backgroundColor = field
        urlField.textColor = fg
        themeButton.setTitleColor(fg, for: .normal)
        barButtons.forEach { $0.setTitleColor(fg, for: .normal) }
    }

    @objc private func toggleTheme() {
        darkMode.toggle()
        UserDefaults.standard.set(darkMode ? "dark" : "light", forKey: "veinTheme")
        applyTheme()
        let mode = darkMode ? "dark" : "light"
        let isLight = darkMode ? "false" : "true"
        webView.evaluateJavaScript("localStorage.setItem('veinMobileTheme','\(mode)');document.body.classList.toggle('light',\(isLight));")
    }

    @objc private func goBack() {
        if webView.canGoBack { webView.goBack() }
    }

    @objc private func goForward() {
        if webView.canGoForward { webView.goForward() }
    }

    @objc private func goHome() {
        if let url = Bundle.main.url(forResource: "home", withExtension: "html") {
            webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        }
    }

    @objc private func reloadPage() {
        webView.reload()
    }

    @objc private func openExpel() {
        if let url = URL(string: "https://expel.lol") {
            webView.load(URLRequest(url: url))
        }
    }
}
