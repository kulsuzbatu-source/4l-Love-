import { useState } from 'react';
import { BellRing } from 'lucide-react';
import {
  DjSection,
  MemoriesSection,
  ProfileSection,
  SettingsSection,
} from './components/BubbleSections';
import { ChatTab } from './components/ChatTab';
import { CinemaTab } from './components/CinemaTab';
import { CloudSyncModal } from './components/CloudSyncModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingNavDock } from './components/FloatingNavDock';
import { GameTab } from './components/GameTab';
import { HeaderBar } from './components/HeaderBar';
import { HomeTab } from './components/HomeTab';
import { IdentityModal } from './components/IdentityModal';
import { PinLockModal } from './components/PinLockModal';
import { useRoomStore } from './hooks/useRoomStore';
import type { ActiveTab } from './types/app';

function DortluLoveShell() {
  const store = useRoomStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [orbMenuOpen, setOrbMenuOpen] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [cinemaLightsOff, setCinemaLightsOff] = useState(false);

  const showIdentityModal = store.pinVerified && (!store.currentUserId || identityOpen);
  const isCinema = activeTab === 'cinema';

  return (
    <div
      data-state={store.pinVerified ? 'unlocked' : 'locked'}
      className={`flex flex-col h-dvh w-full relative select-none overflow-hidden transition-colors duration-300 ${
        isCinema && cinemaLightsOff ? 'bg-black' : 'bg-[#08080d]'
      } ${store.isShaking ? 'shake-active' : ''}`}
    >
      {!store.pinVerified && <PinLockModal onVerify={store.verifyPin} />}

      {showIdentityModal && (
        <IdentityModal
          users={store.appState.users}
          currentUserId={store.currentUserId}
          onSelect={(id) => {
            store.selectUser(id);
            setIdentityOpen(false);
          }}
          onClose={store.currentUserId ? () => setIdentityOpen(false) : undefined}
        />
      )}

      {cloudModalOpen && (
        <CloudSyncModal
          firebaseUser={store.firebaseUser}
          cloudRoomId={store.cloudRoomId}
          isCloudConnected={store.isCloudConnected}
          cloudError={store.cloudError}
          cloudBusy={store.cloudBusy}
          users={store.appState.users}
          currentUserId={store.currentUserId}
          onSignIn={store.signInWithGoogle}
          onSignOut={store.signOutGoogle}
          onConnectRoom={store.connectCloudRoom}
          onDisconnectRoom={store.disconnectCloudRoom}
          onClose={() => setCloudModalOpen(false)}
        />
      )}

      {store.toastMsg && (
        <div
          role="status"
          className="fixed top-15 left-1/2 -translate-x-1/2 z-50 bg-rose-600 text-white px-4 py-2 rounded-full text-xs font-bold shadow-xl flex items-center gap-2 whitespace-nowrap"
        >
          <BellRing className="w-4 h-4" aria-hidden="true" />
          <span>{store.toastMsg}</span>
        </div>
      )}

      <div className={isCinema && cinemaLightsOff ? 'opacity-25 hover:opacity-100 transition-opacity' : ''}>
        <HeaderBar
          activeUser={store.activeUser}
          dj={store.appState.dj}
          isCloudConnected={store.isCloudConnected}
          onOpenDj={() => {
            setOrbMenuOpen(false);
            setCinemaLightsOff(false);
            setActiveTab('dj');
          }}
          onOpenCloud={() => setCloudModalOpen(true)}
          onOpenIdentity={() => setIdentityOpen(true)}
        />
      </div>

      <main className={`flex-1 min-h-0 relative overflow-hidden ${isCinema ? 'pb-0' : 'pb-20'}`}>
        {activeTab === 'home' && (
          <HomeTab
            users={store.appState.users}
            currentUserId={store.currentUserId}
            scores={store.appState.scores}
            onNudge={store.nudgeUser}
          />
        )}

        {activeTab === 'game' && (
          <GameTab
            users={store.appState.users}
            currentUserId={store.currentUserId}
            game={store.appState.game}
            aiLoading={store.aiQuestionLoading}
            aiNotice={store.aiQuestionNotice}
            onSelectCategory={(cat) => store.generateNextQuestion(cat, false)}
            onNextQuestion={(cat, useAi) => store.generateNextQuestion(cat, useAi)}
            onSubmitAnswer={store.submitGameAnswer}
            onRevealAnswers={store.revealAnswers}
            onVote={store.voteAnswer}
            onRequireIdentity={() => setIdentityOpen(true)}
          />
        )}

        {activeTab === 'chat' && (
          <ChatTab
            users={store.appState.users}
            currentUserId={store.currentUserId}
            messages={store.appState.groupMessages}
            onSend={store.sendGroupMessage}
            onRequireIdentity={() => setIdentityOpen(true)}
          />
        )}

        {activeTab === 'cinema' && (
          <CinemaTab
            users={store.appState.users}
            currentUserId={store.currentUserId}
            seatOrder={store.appState.seatOrder}
            cinemaVideoUrl={store.appState.cinemaVideoUrl}
            cinemaSync={store.appState.cinemaSync}
            cinemaMessages={store.appState.cinemaMessages}
            floatingEmojis={store.floatingEmojis}
            lightsOff={cinemaLightsOff}
            localClientId={store.localClientId}
            onlinePeers={store.onlinePeers}
            sendWsSignal={store.sendWsSignal}
            subscribeWsSignal={store.subscribeWsSignal}
            updatePresenceMedia={store.updatePresenceMedia}
            onToggleLightsOff={() => setCinemaLightsOff((v) => !v)}
            onExitRoom={() => {
              setCinemaLightsOff(false);
              setActiveTab('home');
            }}
            onSetVideoUrl={store.setCinemaVideoUrl}
            onSyncPlayback={store.syncCinemaPlayback}
            onSwapSeats={store.swapCinemaSeats}
            onSendCinemaMessage={store.sendCinemaMessage}
            onSendEmoji={store.sendCinemaEmoji}
            onRequireIdentity={() => setIdentityOpen(true)}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileSection users={store.appState.users} onSave={store.saveProfiles} />
        )}

        {activeTab === 'memories' && (
          <MemoriesSection
            memories={store.appState.memories}
            onAdd={store.addMemory}
            onRemove={store.removeMemory}
          />
        )}

        {activeTab === 'dj' && (
          <DjSection dj={store.appState.dj} onUpdateDj={store.updateDj} />
        )}

        {activeTab === 'settings' && (
          <SettingsSection currentPin={store.appState.roomPin} onUpdatePin={store.updatePin} />
        )}
      </main>

      <FloatingNavDock
        activeTab={activeTab}
        orbMenuOpen={orbMenuOpen}
        onSelectTab={(tab) => {
          setOrbMenuOpen(false);
          if (tab !== 'cinema') setCinemaLightsOff(false);
          setActiveTab(tab);
        }}
        onToggleOrbMenu={() => setOrbMenuOpen((v) => !v)}
        onCloseOrbMenu={() => setOrbMenuOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DortluLoveShell />
    </ErrorBoundary>
  );
}
