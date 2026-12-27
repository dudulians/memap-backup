import SwiftUI

@main
struct ShimmerApp: App {
    var body: some Scene {
        WindowGroup {
            GameView()
                .ignoresSafeArea()
                .background(Color("Launch").ignoresSafeArea())
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
                // a stroke that starts at the edge of the screen belongs to the picture first
                .defersSystemGestures(on: .all)
        }
    }
}
